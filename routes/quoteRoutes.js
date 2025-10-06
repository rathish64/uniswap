import express from 'express';
import { getQuoteBasic, getQuoteFull, validateTradeInfo } from '../views/quote.js';
import { getTokenBySymbol, TOKEN_LISTS, chain } from '../views/balance.js';

const router = express.Router();

// Helper function to get token info by symbol
function getTokenInfo(symbol) {
  const tokenAddress = getTokenBySymbol(symbol);
  if (!tokenAddress) {
    throw new Error(`Token symbol '${symbol}' not found on ${chain} network`);
  }
  
  // Get token decimals from known tokens (you may want to fetch this dynamically)
  const tokenDecimals = {
    'ETH': 18,
    'WETH': 18,
    'USDC': 6,
    'USDT': 6,
    'DAI': 18,
    'WBTC': 8,
    'UNI': 18,
    'AAVE': 18,
    'LINK': 18,
    'SHIB': 18,
    'BUSD': 18
  };
  
  return {
    address: tokenAddress,
    symbol: symbol.toUpperCase(),
    decimals: tokenDecimals[symbol.toUpperCase()] || 18
  };
}

// Helper function to create TradeInfo object from API parameters
function createTradeInfo(inputSymbol, outputSymbol, amountIn, poolFee = 3000, sqrtPriceLimitX96 = null) {
  const inputToken = getTokenInfo(inputSymbol);
  const outputToken = getTokenInfo(outputSymbol);
  
  return {
    InAddress: inputToken.address,
    OutAddress: outputToken.address,
    InSymbol: inputToken.symbol,
    OutSymbol: outputToken.symbol,
    amountIn: parseFloat(amountIn),
    InDecimal: inputToken.decimals,
    OutDecimal: outputToken.decimals,
    poolFee: parseInt(poolFee),
    sqrtPriceLimitX96: sqrtPriceLimitX96
  };
}

// GET /api/quote/basic - Get basic quote (fastest)
router.get('/basic', async (req, res) => {
  try {
    const { inputToken, outputToken, amountIn, poolFee = 3000, sqrtPriceLimitX96 } = req.query;
    
    // Validate required parameters
    if (!inputToken || !outputToken || !amountIn) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: inputToken, outputToken, amountIn'
      });
    }
    
    if (parseFloat(amountIn) <= 0) {
      return res.status(400).json({
        success: false,
        error: 'amountIn must be greater than 0'
      });
    }
    
    // Create trade info
    const tradeInfo = createTradeInfo(inputToken, outputToken, amountIn, poolFee, sqrtPriceLimitX96);
    
    // Validate trade info
    validateTradeInfo(tradeInfo);
    
    // Get quote
    const quote = await getQuoteBasic(tradeInfo);
    
    if (!quote.ok) {
      return res.status(500).json({
        success: false,
        error: quote.error,
        timestamp: quote.at
      });
    }
    
    res.json({
      success: true,
      data: quote,
      chain,
      type: 'basic'
    });
    
  } catch (error) {
    console.error('Error getting basic quote:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/quote/full - Get full quote with pool information
router.get('/full', async (req, res) => {
  try {
    const { inputToken, outputToken, amountIn, poolFee = 3000, sqrtPriceLimitX96 } = req.query;
    
    // Validate required parameters
    if (!inputToken || !outputToken || !amountIn) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: inputToken, outputToken, amountIn'
      });
    }
    
    if (parseFloat(amountIn) <= 0) {
      return res.status(400).json({
        success: false,
        error: 'amountIn must be greater than 0'
      });
    }
    
    // Create trade info
    const tradeInfo = createTradeInfo(inputToken, outputToken, amountIn, poolFee, sqrtPriceLimitX96);
    
    // Validate trade info
    validateTradeInfo(tradeInfo);
    
    // Get quote
    const quote = await getQuoteFull(tradeInfo);
    
    if (!quote.ok) {
      return res.status(500).json({
        success: false,
        error: quote.error,
        timestamp: quote.at
      });
    }
    
    res.json({
      success: true,
      data: quote,
      chain,
      type: 'full'
    });
    
  } catch (error) {
    console.error('Error getting full quote:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// POST /api/quote/basic - Get basic quote with body parameters
router.post('/basic', async (req, res) => {
  try {
    const { inputToken, outputToken, amountIn, poolFee = 3000, sqrtPriceLimitX96 } = req.body;
    
    // Validate required parameters
    if (!inputToken || !outputToken || !amountIn) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: inputToken, outputToken, amountIn'
      });
    }
    
    if (parseFloat(amountIn) <= 0) {
      return res.status(400).json({
        success: false,
        error: 'amountIn must be greater than 0'
      });
    }
    
    // Create trade info
    const tradeInfo = createTradeInfo(inputToken, outputToken, amountIn, poolFee, sqrtPriceLimitX96);
    
    // Validate trade info
    validateTradeInfo(tradeInfo);
    
    // Get quote
    const quote = await getQuoteBasic(tradeInfo);
    
    if (!quote.ok) {
      return res.status(500).json({
        success: false,
        error: quote.error,
        timestamp: quote.at
      });
    }
    
    res.json({
      success: true,
      data: quote,
      chain,
      type: 'basic'
    });
    
  } catch (error) {
    console.error('Error getting basic quote:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// POST /api/quote/full - Get full quote with body parameters
router.post('/full', async (req, res) => {
  try {
    const { inputToken, outputToken, amountIn, poolFee = 3000, sqrtPriceLimitX96 } = req.body;
    
    // Validate required parameters
    if (!inputToken || !outputToken || !amountIn) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: inputToken, outputToken, amountIn'
      });
    }
    
    if (parseFloat(amountIn) <= 0) {
      return res.status(400).json({
        success: false,
        error: 'amountIn must be greater than 0'
      });
    }
    
    // Create trade info
    const tradeInfo = createTradeInfo(inputToken, outputToken, amountIn, poolFee, sqrtPriceLimitX96);
    
    // Validate trade info
    validateTradeInfo(tradeInfo);
    
    // Get quote
    const quote = await getQuoteFull(tradeInfo);
    
    if (!quote.ok) {
      return res.status(500).json({
        success: false,
        error: quote.error,
        timestamp: quote.at
      });
    }
    
    res.json({
      success: true,
      data: quote,
      chain,
      type: 'full'
    });
    
  } catch (error) {
    console.error('Error getting full quote:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});


// GET /api/quote/pools - Get common pool fee tiers
router.get('/pools', (req, res) => {
  try {
    const poolFees = [
      { fee: 500, description: '0.05% - Most stable pairs' },
      { fee: 3000, description: '0.3% - Most common pairs' },
      { fee: 10000, description: '1% - Exotic pairs' }
    ];
    
    res.json({
      success: true,
      data: {
        chain,
        poolFees,
        defaultFee: 3000
      }
    });
  } catch (error) {
    console.error('Error getting pool fees:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;