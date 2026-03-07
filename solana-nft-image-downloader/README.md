# Solana NFT Image Downloader

Bulk download every image from a Solana NFT collection in seconds. Zero external dependencies — runs on Python 3.7+ standard library only.

Uses the [Helius DAS API](https://docs.helius.dev/compression-and-das-api/digital-asset-standard-das-api) to enumerate assets and pull image URLs, then downloads them concurrently.

## Quick Start

```bash
# By verified creator address
python3 download.py --creator FCkaSc9FqGrQTfP6NkiyempWZShcUZssutVhHUmf93cW

# By Magic Eden collection slug
python3 download.py --collection trillionbears

# With all options
python3 download.py \
  --collection degods \
  --api-key YOUR_KEY \
  --output ./degods-images \
  --workers 30 \
  --retries 5
```

## Requirements

- **Python 3.7+** (no pip installs needed)
- **Helius API key** — [get one free](https://dashboard.helius.dev) (basic plan works)

### API Key

Pass your key one of two ways:

```bash
# Environment variable
export HELIUS_API_KEY=your-key-here
python3 download.py --collection trillionbears

# CLI argument
python3 download.py --collection trillionbears --api-key your-key-here
```

Or copy `.env.example` to `.env` and source it:
```bash
cp .env.example .env
# edit .env with your key
source .env
python3 download.py --collection trillionbears
```

## Options

| Flag | Default | Description |
|------|---------|-------------|
| `--creator` | — | Verified creator address (base58). Mutually exclusive with `--collection`. |
| `--collection` | — | Magic Eden slug (e.g. `trillionbears`). Resolves to creator address automatically. |
| `--api-key` | `$HELIUS_API_KEY` | Helius API key. |
| `--output` | `images/` | Directory to save images. |
| `--workers` | `20` | Number of concurrent download threads. |
| `--retries` | `3` | Retry attempts per failed image. |

## How It Works

1. **Resolve creator** — If given a Magic Eden slug, fetches one listing to find the verified creator address. Otherwise uses the address directly.
2. **Enumerate assets** — Calls `searchAssets` on the Helius DAS API with the verified creator, paginating through all results (up to 1000 per page).
3. **Extract image URLs** — Pulls the image link from each asset's `content.links.image` or `content.files`.
4. **Download concurrently** — Uses Python's `ThreadPoolExecutor` to download images in parallel. Skips files that already exist on disk.
5. **Retry on failure** — Failed downloads are retried with exponential backoff.

## Finding the Creator Address

If you don't know the creator address for a collection:

1. Find any NFT mint address from the collection (e.g. on [Magic Eden](https://magiceden.io), [Tensor](https://tensor.trade), or [SolScan](https://solscan.io))
2. Look it up on [XRAY](https://xray.helius.dev) or SolScan to see its creators
3. The **verified creator** (usually with 0% share) is what you want

Or just use `--collection` with the Magic Eden slug and let the script figure it out.

## Credit Cost

Each run uses approximately:
- **10 Helius credits** per 1000 assets enumerated (DAS `searchAssets`)
- Image downloads are free (served from CDNs like `pinit.io`, `arweave`, `nftstorage`)

A free Helius plan has plenty of credits for this.

## License

MIT
