import { ethers } from "ethers";
import 'dotenv/config';

const PROVIDER_KEY = process.env.PROVIDER_KEY || null;
const KEY = process.env.KEY || null;
const WalletAddress = process.env.WalletAddress || null;

if (!PROVIDER_KEY || !KEY || !WalletAddress) {
  throw new Error("Please set your PROVIDER_KEY, KEY, and WalletAddress in the .env file");
}

const chain = process.env.chain || 'mainnet';
if (!['mainnet', 'sepolia'].includes(chain)) {
  throw new Error("Invalid chain in .env file. Supported: mainnet, sepolia");
}

const RPC = chain === 'sepolia' 
  ? 'https://sepolia.infura.io/v3/' + PROVIDER_KEY 
  : 'https://mainnet.infura.io/v3/' + PROVIDER_KEY;

const V3_FACTORY = chain === 'sepolia' 
  ? "0x0227628f3F023bb0B980b67D528571c95c6DaC1c" 
  : "0x1F98431c8aD98523631AE4a59f267346ea31F984";

// ✅ USE SWAPROUTER02 - Available on both mainnet and Sepolia
// This is the current standard router (NO deadline in params)
const SwapRouter = chain === 'sepolia' 
  ? '0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E'  // SwapRouter02 on Sepolia
  : '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45'; // SwapRouter02 on Mainnet

const UniversalRouter = chain === 'sepolia' 
  ? '0x3A9D48AB9751398BbFa63ad67599Bb04e4BdF98b' 
  : '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD';

const quoterV2 = chain === 'sepolia' 
  ? "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3" 
  : "0x61fFE014bA17989E743c5F6cB21bF9697530B21e";

// Create provider and wallet
const provider = new ethers.providers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(KEY, provider);

export const TOKEN_LISTS = {
  mainnet: {
    USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    DAI: "0x6B175474E89094C44Da98b954EedeAC495271d0F",
    WBTC: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599",
    WETH: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
    UNI: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
    AAVE: "0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9",
    LINK: "0x514910771AF9Ca656af840dff83E8264EcF986CA",
    SHIB: "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE",
    BUSD: "0x4Fabb145d64652a948d72533023f6E7A623C7C53",
  },
  sepolia: {
    USDC: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    DAI: "0x53844F9577C2334e541Aec7Df7174ECe5dF1fCf0",
    WETH: "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",
    WBTC: '0x29f2D40B0605204364af54EC677bD022dA425d03'
  }
};

// Current chain tokens
const TOKENS = chain === 'sepolia' ? TOKEN_LISTS.sepolia : TOKEN_LISTS.mainnet;

const TOKEN_DECIMALS = {
  mainnet: {
    USDC: 6,
    USDT: 6,
    DAI: 18,
    WBTC: 8,
    WETH: 18,
    UNI: 18,
    AAVE: 18,
    LINK: 18,
    SHIB: 18,
    BUSD: 18,
  },
  sepolia: {
    USDC: 6,
    DAI: 18,
    WETH: 18,
    WBTC: 8,
  }
};

// Export all constants
export {
  PROVIDER_KEY,
  KEY,
  WalletAddress,
  chain,
  RPC,
  V3_FACTORY,
  SwapRouter,      // SwapRouter02
  UniversalRouter,
  quoterV2,
  provider,
  wallet,
  TOKENS,
  TOKEN_DECIMALS
};

// Verification log
console.log(`\n🔧 Uniswap Configuration`);
console.log(`Chain: ${chain}`);
console.log(`SwapRouter02: ${SwapRouter}`);
console.log(`Factory: ${V3_FACTORY}`);
console.log(`QuoterV2: ${quoterV2}`);
console.log(`Available tokens: ${Object.keys(TOKENS).join(', ')}`);