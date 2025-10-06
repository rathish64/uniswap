import { ethers } from "ethers";
import { TOKEN_LISTS, chain, provider, wallet } from '../utils/const.js';

// ERC-20 Token ABI (minimal interface for balance checking)
const ERC20_ABI = [
  {
    "constant": true,
    "inputs": [{"name": "_owner", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"name": "balance", "type": "uint256"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "decimals",
    "outputs": [{"name": "", "type": "uint8"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "symbol",
    "outputs": [{"name": "", "type": "string"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "name",
    "outputs": [{"name": "", "type": "string"}],
    "type": "function"
  }
];

export async function getTokenBalance(tokenAddress) {
  try {
    // Get wallet address
    const address = await wallet.getAddress();

    // Create token contract instance
    const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);

    // Get token info
    const [balance, decimals, symbol, name] = await Promise.all([
      tokenContract.balanceOf(address),
      tokenContract.decimals(),
      tokenContract.symbol(),
      tokenContract.name()
    ]);

    // Format balance using token decimals
    const formattedBalance = ethers.utils.formatUnits(balance, decimals);

    console.log(
      `${chain} ${symbol} (${name}) Balance:`,
      formattedBalance,
      symbol
    );
    
    return {
      balance: formattedBalance,
      symbol: symbol,
      name: name,
      decimals: decimals,
      rawBalance: balance.toString()
    };
  } catch (error) {
    console.error("Error fetching token balance:", error);
    throw error;
  }
}

export async function getEthBalance() {
  try {
    // Get wallet address
    const address = await wallet.getAddress();

    // Get ETH (native coin) balance
    const balance = await provider.getBalance(address);

    const formattedBalance = ethers.utils.formatEther(balance);
    
    console.log(
      `${chain} ETH Balance:`,
      formattedBalance,
      "ETH"
    );
    return formattedBalance;
  } catch (error) {
    console.error("Error fetching ETH balance:", error);
    throw error;
  }
}

export async function getAllTokenBalances(tokenAddresses, includeEth = true) {
  try {
    const balances = [];
    
    // Include ETH balance if requested
    if (includeEth) {
      try {
        const ethBalance = await getEthBalance();
        if (parseFloat(ethBalance) > 0) {
          balances.push({
            address: "ETH",
            balance: ethBalance,
            symbol: "ETH",
            name: "Ethereum",
            decimals: 18,
            rawBalance: ethBalance
          });
        }
      } catch (error) {
        console.error("Error fetching ETH balance:", error);
      }
    }

    // Check each token balance
    for (const tokenAddress of tokenAddresses) {
      try {
        const tokenData = await getTokenBalance(tokenAddress);
        
        // Only include tokens with balance > 0
        if (parseFloat(tokenData.balance) > 0) {
          balances.push({
            address: tokenAddress,
            ...tokenData
          });
        }
      } catch (error) {
        console.error(`Error fetching balance for token ${tokenAddress}:`, error.message);
      }
    }

    console.log(`\n=== ${chain} Tokens with Balance > 0 ===`);
    balances.forEach(token => {
      console.log(`${token.symbol}: ${token.balance} (${token.name})`);
    });
    console.log(`Total tokens with balance: ${balances.length}`);

    return balances;
  } catch (error) {
    console.error("Error fetching all token balances:", error);
    throw error;
  }
}

// Export TOKEN_LISTS and chain from const.js for external use
export { TOKEN_LISTS, chain };

// Helper function to get token addresses by symbol for current chain
export function getTokenAddresses() {
  const chainTokens = TOKEN_LISTS[chain];
  return Object.values(chainTokens);
}

// Helper function to get token address by symbol
export function getTokenBySymbol(symbol) {
  const chainTokens = TOKEN_LISTS[chain];
  return chainTokens[symbol.toUpperCase()];
}

// Test function (run when file is executed directly)
async function test() {
  try {
    console.log(`Testing balance functions on ${chain} network...`);
    
    // Test ETH balance
    console.log('\n1. Testing ETH balance:');
    await getEthBalance();
    
    // Test specific token balance (USDC)
    console.log('\n2. Testing USDC balance:');
    const usdcAddress = getTokenBySymbol('USDC');
    if (usdcAddress) {
      await getTokenBalance(usdcAddress);
    }
    
    console.log('\n✅ Balance functions working correctly!');
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run test if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  test();
}