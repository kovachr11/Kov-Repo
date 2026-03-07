#!/usr/bin/env python3
"""
Bulk download all NFT images from a Solana collection via Helius DAS API.
Zero external dependencies — Python 3.7+ standard library only.

Usage:
  python3 download.py --creator <CREATOR_ADDRESS>
  python3 download.py --collection <MAGIC_EDEN_SLUG>
  python3 download.py --creator <ADDR> --api-key <KEY> --output ./my-images --workers 30
"""

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DEFAULT_OUTPUT = "images"
DEFAULT_WORKERS = 20
DEFAULT_RETRIES = 3
TIMEOUT_FETCH = 60
TIMEOUT_DOWNLOAD = 60


def resolve_api_key(cli_key):
    key = cli_key or os.environ.get("HELIUS_API_KEY")
    if not key:
        print("Error: No API key provided.")
        print("  Pass --api-key <KEY> or set HELIUS_API_KEY env var.")
        print("  Get a free key at https://dashboard.helius.dev")
        sys.exit(1)
    return key


def rpc_post(rpc_url, payload):
    req = Request(
        rpc_url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urlopen(req, timeout=TIMEOUT_FETCH) as resp:
        return json.loads(resp.read())


def resolve_creator_from_slug(slug):
    """Fetch one listing from Magic Eden to discover the verified creator address."""
    url = f"https://api-mainnet.magiceden.dev/v2/collections/{slug}/listings?offset=0&limit=1"
    req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urlopen(req, timeout=TIMEOUT_FETCH) as resp:
            listings = json.loads(resp.read())
    except (HTTPError, URLError) as e:
        print(f"Error: Could not fetch Magic Eden listings for '{slug}': {e}")
        sys.exit(1)

    if not listings:
        print(f"Error: No listings found for collection '{slug}' on Magic Eden.")
        sys.exit(1)

    token = listings[0].get("token", {})
    creators = token.get("properties", {}).get("creators", [])

    for c in creators:
        if c.get("share", 0) == 0:
            return c["address"]

    if creators:
        return creators[0]["address"]

    mint = token.get("mintAddress")
    if mint:
        print(f"  No creators in ME listing data. Trying Helius getAsset for mint {mint}...")
        return None

    print("Error: Could not determine creator address from Magic Eden listing.")
    sys.exit(1)


def resolve_creator_via_helius(slug, rpc_url):
    """Fallback: get a mint from ME, then look up its creator via Helius."""
    url = f"https://api-mainnet.magiceden.dev/v2/collections/{slug}/listings?offset=0&limit=1"
    req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urlopen(req, timeout=TIMEOUT_FETCH) as resp:
        listings = json.loads(resp.read())

    mint = listings[0].get("token", {}).get("mintAddress")
    if not mint:
        print("Error: Could not find a mint address from Magic Eden.")
        sys.exit(1)

    data = rpc_post(rpc_url, {
        "jsonrpc": "2.0", "id": "resolve",
        "method": "getAsset", "params": {"id": mint},
    })
    asset = data.get("result", {})
    for c in asset.get("creators", []):
        if c.get("verified"):
            print(f"  Resolved verified creator: {c['address']}")
            return c["address"]

    creators = asset.get("creators", [])
    if creators:
        print(f"  Using first creator: {creators[0]['address']}")
        return creators[0]["address"]

    print("Error: Could not determine creator from Helius asset data.")
    sys.exit(1)


def fetch_all_assets(rpc_url, creator):
    assets = []
    page = 1
    while True:
        data = rpc_post(rpc_url, {
            "jsonrpc": "2.0", "id": "dl",
            "method": "searchAssets",
            "params": {
                "creatorAddress": creator,
                "creatorVerified": True,
                "page": page,
                "limit": 1000,
            },
        })
        items = data.get("result", {}).get("items", [])
        if not items:
            break
        assets.extend(items)
        print(f"  Page {page}: {len(items)} assets (total: {len(assets)})")
        if len(items) < 1000:
            break
        page += 1
    return assets


def extract_image_info(asset):
    content = asset.get("content", {})
    name = content.get("metadata", {}).get("name", "").strip()
    mint = asset.get("id", "unknown")
    if not name:
        name = mint

    img = None
    links = content.get("links", {})
    if links.get("image"):
        img = links["image"]
    if not img:
        for f in content.get("files", []):
            mime = f.get("mime", f.get("type", ""))
            if "image" in mime:
                img = f.get("uri")
                break

    safe_name = "".join(c if c.isalnum() or c in "-_ " else "" for c in name).strip()
    return safe_name, img, mint


def already_downloaded(out_dir, name):
    for ext in (".png", ".jpg", ".gif", ".webp"):
        if (out_dir / f"{name}{ext}").exists():
            return True
    return False


def download_one(out_dir, name, url, retries):
    for attempt in range(retries):
        try:
            req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urlopen(req, timeout=TIMEOUT_DOWNLOAD) as resp:
                ct = resp.headers.get("Content-Type", "")
                ext = ".png"
                if "jpeg" in ct or "jpg" in ct:
                    ext = ".jpg"
                elif "gif" in ct:
                    ext = ".gif"
                elif "webp" in ct:
                    ext = ".webp"
                data = resp.read()
                (out_dir / f"{name}{ext}").write_bytes(data)
                return name, True, None
        except Exception as e:
            if attempt == retries - 1:
                return name, False, str(e)
            time.sleep(2 * (attempt + 1))
    return name, False, "max retries"


def main():
    parser = argparse.ArgumentParser(
        description="Bulk download NFT images from any Solana collection via Helius DAS API."
    )
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--creator", help="Verified creator address (base58)")
    source.add_argument("--collection", help="Magic Eden collection slug (e.g. 'trillionbears')")
    parser.add_argument("--api-key", help="Helius API key (or set HELIUS_API_KEY env var)")
    parser.add_argument("--output", default=DEFAULT_OUTPUT, help=f"Output directory (default: {DEFAULT_OUTPUT})")
    parser.add_argument("--workers", type=int, default=DEFAULT_WORKERS, help=f"Concurrent downloads (default: {DEFAULT_WORKERS})")
    parser.add_argument("--retries", type=int, default=DEFAULT_RETRIES, help=f"Retries per image (default: {DEFAULT_RETRIES})")
    args = parser.parse_args()

    api_key = resolve_api_key(args.api_key)
    rpc_url = f"https://mainnet.helius-rpc.com/?api-key={api_key}"
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Resolve creator address
    if args.creator:
        creator = args.creator
    else:
        print(f"Resolving creator address for '{args.collection}' via Magic Eden...")
        creator = resolve_creator_from_slug(args.collection)
        if not creator:
            creator = resolve_creator_via_helius(args.collection, rpc_url)
        print(f"  Creator: {creator}\n")

    # Fetch all assets
    print("Fetching assets from Helius DAS API...")
    assets = fetch_all_assets(rpc_url, creator)
    if not assets:
        print("No assets found for this creator.")
        sys.exit(1)

    # Build download list, skipping existing
    download_list = []
    skipped_existing = 0
    no_image = 0
    for asset in assets:
        name, img_url, mint = extract_image_info(asset)
        if not img_url:
            no_image += 1
            continue
        if already_downloaded(out_dir, name):
            skipped_existing += 1
            continue
        download_list.append((name, img_url))

    print(f"\nFound {len(assets)} NFTs total")
    if skipped_existing:
        print(f"  {skipped_existing} already downloaded (skipped)")
    if no_image:
        print(f"  {no_image} with no image URL")
    print(f"  {len(download_list)} to download\n")

    if not download_list:
        print("Nothing to download.")
        return

    # Download
    t0 = time.time()
    ok = 0
    failed = []

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {
            pool.submit(download_one, out_dir, name, url, args.retries): name
            for name, url in download_list
        }
        for future in as_completed(futures):
            name, success, err = future.result()
            if success:
                ok += 1
                if ok % 50 == 0 or ok == len(download_list):
                    print(f"  Progress: {ok}/{len(download_list)}")
            else:
                failed.append((name, err))

    elapsed = time.time() - t0
    print(f"\nDone! {ok}/{len(download_list)} images saved to ./{out_dir}/")
    print(f"Time: {elapsed:.1f}s")

    if failed:
        print(f"\n{len(failed)} failed:")
        for name, err in failed:
            print(f"  {name}: {err}")


if __name__ == "__main__":
    main()
