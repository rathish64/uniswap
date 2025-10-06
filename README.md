# Uniswap API Server

A comprehensive Node.js/Express API server for interacting with Uniswap protocols, providing endpoints for token balances, quotes, swaps, and route discovery.

## 🚀 Features

- **Balance Management**: Check ETH and token balances for any address
- **Quote Generation**: Get swap quotes with various configurations
- **Token Address Resolution**: Retrieve token contract addresses by symbol
- **Swap Execution**: Execute exact input/output swaps
- **Route Discovery**: Find optimal trading routes between tokens
- **Multi-chain Support**: Configurable blockchain network support
- **API Documentation Export**: Generate Excel files with all available endpoints

## 📋 Table of Contents

- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [API Endpoints](#api-endpoints)
- [Examples](#examples)
- [Environment Variables](#environment-variables)
- [Contributing](#contributing)
- [License](#license)

## 🛠 Installation

### Prerequisites

- Node.js (v16 or higher)
- pnpm (recommended) or npm
- A blockchain RPC endpoint (Infura, Alchemy, etc.)

### Clone and Install

```bash
git clone <repository-url>
cd uniswap
pnpm install
```

### Environment Setup

Create a `.env` file in the root directory:

```env
PORT=3000
RPC_URL=your_rpc_endpoint_here
PRIVATE_KEY=your_private_key_here
WALLET_ADDRESS=your_wallet_address_here
```

## ⚙️ Configuration

The project uses configuration files in the `utils/` directory:

- `config.js` - Main configuration settings
- `const.js` - Constants and chain configuration
- `utils.js` - Utility functions

## 🚀 Usage

### Development

```bash
pnpm run dev
```

### Production

```bash
pnpm start
```

### Testing

```bash
pnpm test
```

The server will start on `http://localhost:3000` (or your configured PORT).

## 📚 API Endpoints

### Health Check

- `GET /` - Server status and available endpoints overview

### Balance Endpoints

- `GET /api/balance/eth` - Get ETH balance
- `GET /api/balance/token/:symbol` - Get token balance by symbol
- `GET /api/balance/token` - Get all token balances
- `POST /api/balance/custom` - Get custom token balances
- `GET /api/balance/token-lists` - Get supported token lists

### Quote Endpoints

- `GET /api/quote/basic` - Get basic swap quote
- `POST /api/quote/basic` - Get basic swap quote (POST)
- `GET /api/quote/full` - Get detailed swap quote
- `POST /api/quote/full` - Get detailed swap quote (POST)
- `GET /api/quote/tokens` - Get available tokens for quotes
- `GET /api/quote/pools` - Get pool fee information

### Address Endpoints

- `GET /api/address/symbol/:symbol` - Get token address by symbol
- `GET /api/address/symbols` - Get multiple token addresses
- `POST /api/address/symbols` - Get multiple token addresses (POST)
- `POST /api/address/batch` - Batch address lookup
- `GET /api/address/chains` - Get supported chains
- `DELETE /api/address/cache` - Clear address cache

### Swap Endpoints

- `POST /api/swap/exact-input` - Execute exact input swap
- `POST /api/swap/exact-output` - Execute exact output swap
- `GET /api/swap/supported-tokens` - Get supported tokens for swaps
- `POST /api/swap/approve` - Approve token for swapping
- `GET /api/swap/allowance/:token` - Check token allowance

### Route Discovery

- `GET /api/route/discover` - Discover optimal trading route
- `POST /api/route/discover` - Discover optimal trading route (POST)
- `POST /api/route/batch-discover` - Batch route discovery
- `GET /api/route/supported-tokens` - Get supported tokens for routing

### Utility Endpoints

- `GET /all-api/excel` - Export all API endpoints to Excel file

## 💡 Examples

### Get ETH Balance

```bash
curl -X GET "http://localhost:3000/api/balance/eth"
```

Response:
```json
{
  "success": true,
  "data": {
    "chain": "mainnet",
    "symbol": "ETH",
    "name": "Ethereum",
    "balance": "1.234567890123456789",
    "decimals": 18
  }
}
```

### Get Swap Quote

```bash
curl -X GET "http://localhost:3000/api/quote/basic?inputToken=USDC&outputToken=WETH&amountIn=100"
```

### Execute Swap

```bash
curl -X POST "http://localhost:3000/api/swap/exact-input" \
  -H "Content-Type: application/json" \
  -d '{
    "inputToken": "USDC",
    "outputToken": "WETH",
    "amountIn": "100",
    "slippageTolerance": 0.5
  }'
```

### Discover Route

```bash
curl -X GET "http://localhost:3000/api/route/discover?tokenIn=USDC&tokenOut=WETH&amountIn=100"
```

## 🔧 Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `PORT` | Server port | No | 3000 |
| `RPC_URL` | Blockchain RPC endpoint | Yes | - |
| `PRIVATE_KEY` | Wallet private key for transactions | Yes | - |
| `WALLET_ADDRESS` | Wallet address | Yes | - |
| `NODE_ENV` | Environment mode | No | development |

## 📁 Project Structure

```
├── Abi/
│   └── abi.js              # Smart contract ABIs
├── routes/
│   ├── addressRoutes.js    # Token address endpoints
│   ├── balanceRoutes.js    # Balance checking endpoints
│   ├── quoteRoutes.js      # Quote generation endpoints
│   ├── routeRoutes.js      # Route discovery endpoints
│   └── swapRoutes.js       # Swap execution endpoints
├── utils/
│   ├── config.js           # Configuration settings
│   ├── const.js            # Constants and chain config
│   └── utils.js            # Utility functions
├── views/
│   ├── address.js          # Address resolution logic
│   ├── balance.js          # Balance checking logic
│   ├── quote.js            # Quote generation logic
│   ├── routs.js            # Route discovery logic
│   └── swap.js             # Swap execution logic
├── server.js               # Main server file
├── package.json            # Dependencies and scripts
└── README.md               # This file
```

## 🔗 Dependencies

### Core Dependencies

- **Express.js** - Web framework
- **@uniswap/sdk-core** - Uniswap SDK core
- **@uniswap/v4-sdk** - Uniswap V4 SDK
- **ethers** - Ethereum interaction library
- **axios** - HTTP client
- **cors** - Cross-origin resource sharing
- **dotenv** - Environment variable management

### Utility Dependencies

- **exceljs** - Excel file generation
- **express-list-endpoints** - API endpoint listing

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support, please open an issue in the GitHub repository or contact the development team.

## ⚠️ Disclaimer

This software is for educational and development purposes. Always test thoroughly on testnets before using with real funds. The developers are not responsible for any financial losses.

## 🔒 Security

- Never commit private keys or sensitive information to version control
- Use environment variables for all sensitive configuration
- Regularly update dependencies to patch security vulnerabilities
- Test all transactions on testnets first

## 📈 Roadmap

- [ ] Add WebSocket support for real-time updates
- [ ] Implement caching layer for improved performance
- [ ] Add comprehensive test suite
- [ ] Support for additional DEX protocols
- [ ] GraphQL API endpoint
- [ ] Rate limiting and API key authentication