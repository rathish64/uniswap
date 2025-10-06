import axios from "axios";

// Cache for token list to avoid repeated API calls
let tokenCache = null;
let cacheTimestamp = null;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

async function fetchTokenList() {
  const now = Date.now();
  
  // Return cached data if still valid
  if (tokenCache && cacheTimestamp && (now - cacheTimestamp) < CACHE_DURATION) {
    return tokenCache;
  }
  
  const url = "https://tokens.uniswap.org";
  const response = await axios.get(url);

  // Build symbol-to-address map once
  const symbolMap = new Map();
  response.data.tokens.forEach(token => {
    // Handle duplicate symbols by keeping first occurrence or chain priority
    if (!symbolMap.has(token.symbol)) {
      symbolMap.set(token.symbol, [token.address, token.decimals]);
    }
  });
  
  tokenCache = symbolMap;
  cacheTimestamp = now;
  
  return symbolMap;
}

async function getAddressDecimal(symbol) {
  const tokenMap = await fetchTokenList();
  const address_decimal = tokenMap.get(symbol);
  console.log(address_decimal);
  return address_decimal;
}

// Alternative: Get addresses for specific chain
async function getaddressForChain(symbols, chainId = 1) {
  const url = "https://tokens.uniswap.org";
  const response = await axios.get(url);
  
  // Build chain-specific map
  const symbolMap = new Map();
  response.data.tokens.forEach(token => {
    if (token.chainId === chainId && !symbolMap.has(token.symbol)) {
      symbolMap.set(token.symbol, token.address);
    }
  });
  
  const address = {};
  symbols.forEach(symbol => {
    const addr = symbolMap.get(symbol);
    if (addr) {
      address[symbol] = addr;
    }
  });
  
  return address;
}

// Batch function for multiple calls
async function getaddressBatch(symbolArrays) {
  const tokenMap = await fetchTokenList();
  
  return symbolArrays.map(symbols => {
    const address = {};
    symbols.forEach(symbol => {
      const addr = tokenMap.get(symbol);
      if (addr) address[symbol] = addr;
    });
    return address;
  });
}

// Clear cache manually if needed
function clearCache() {
  tokenCache = null;
  cacheTimestamp = null;
}

// Example usage:
// const addresses = await getaddress(['WETH', 'USDC', 'DAI']);
// const ethAddresses = await getaddressForChain(['WETH', 'USDC'], 1);
// const batch = await getaddressBatch([['WETH', 'USDC'], ['DAI', 'USDT']]);

export { getAddressDecimal, getaddressForChain, getaddressBatch, clearCache };