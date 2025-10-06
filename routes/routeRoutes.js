import express from 'express';
import { discoverSwapRoute } from '../views/routs.js';
import { TOKENS, TOKEN_LISTS } from '../utils/const.js';

const router = express.Router();

/**
 * GET /api/route/discover
 * Discover swap route between two tokens using query parameters
 * 
 * Query Parameters:
 * - tokenIn: Token symbol (e.g., "USDC") or address
 * - tokenOut: Token symbol (e.g., "WETH") or address  
 * - amountIn: Amount to swap (optional, defaults to "1")
 * 
 * Example: GET /api/route/discover?tokenIn=USDC&tokenOut=WETH&amountIn=100
 */
router.get('/discover', async (req, res) => {
  try {
    const { tokenIn, tokenOut, amountIn = "1" } = req.query;

    // Validate required parameters
    if (!tokenIn || !tokenOut) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters',
        message: 'Both tokenIn and tokenOut are required',
        example: '/api/route/discover?tokenIn=USDC&tokenOut=WETH&amountIn=100'
      });
    }

    // Convert token symbols to addresses if needed
    const tokenInAddress = resolveTokenAddress(tokenIn);
    const tokenOutAddress = resolveTokenAddress(tokenOut);

    if (!tokenInAddress || !tokenOutAddress) {
      return res.status(400).json({
        success: false,
        error: 'Invalid token',
        message: 'One or both tokens are not supported or invalid addresses',
        supportedTokens: Object.keys(TOKENS),
        providedTokens: { tokenIn, tokenOut }
      });
    }

    console.log(`\n🔍 Route Discovery Request:`);
    console.log(`Token In: ${tokenIn} -> ${tokenInAddress}`);
    console.log(`Token Out: ${tokenOut} -> ${tokenOutAddress}`);
    console.log(`Amount: ${amountIn}`);

    // Discover the swap route
    const result = await discoverSwapRoute(tokenInAddress, tokenOutAddress, amountIn);

    return res.json({
      success: true,
      data: result,
      requestInfo: {
        tokenIn: { input: tokenIn, resolved: tokenInAddress },
        tokenOut: { input: tokenOut, resolved: tokenOutAddress },
        amountIn,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('❌ Route discovery error:', error);
    return res.status(500).json({
      success: false,
      error: 'Route discovery failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * POST /api/route/discover
 * Discover swap route between two tokens using request body
 * 
 * Request Body:
 * {
 *   "tokenIn": "USDC",     // Token symbol or address
 *   "tokenOut": "WETH",    // Token symbol or address
 *   "amountIn": "100"      // Amount to swap (optional)
 * }
 */
router.post('/discover', async (req, res) => {
  try {
    const { tokenIn, tokenOut, amountIn = "1" } = req.body;

    // Validate required parameters
    if (!tokenIn || !tokenOut) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters',
        message: 'Both tokenIn and tokenOut are required in request body',
        expectedBody: {
          tokenIn: "USDC",
          tokenOut: "WETH", 
          amountIn: "100"
        }
      });
    }

    // Convert token symbols to addresses if needed
    const tokenInAddress = resolveTokenAddress(tokenIn);
    const tokenOutAddress = resolveTokenAddress(tokenOut);

    if (!tokenInAddress || !tokenOutAddress) {
      return res.status(400).json({
        success: false,
        error: 'Invalid token',
        message: 'One or both tokens are not supported or invalid addresses',
        supportedTokens: Object.keys(TOKENS),
        providedTokens: { tokenIn, tokenOut }
      });
    }

    console.log(`\n🔍 Route Discovery Request (POST):`);
    console.log(`Token In: ${tokenIn} -> ${tokenInAddress}`);
    console.log(`Token Out: ${tokenOut} -> ${tokenOutAddress}`);
    console.log(`Amount: ${amountIn}`);

    // Discover the swap route
    const result = await discoverSwapRoute(tokenInAddress, tokenOutAddress, amountIn);

    return res.json({
      success: true,
      data: result,
      requestInfo: {
        tokenIn: { input: tokenIn, resolved: tokenInAddress },
        tokenOut: { input: tokenOut, resolved: tokenOutAddress },
        amountIn,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('❌ Route discovery error:', error);
    return res.status(500).json({
      success: false,
      error: 'Route discovery failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/route/supported-tokens
 * Get list of supported tokens for route discovery
 */
router.get('/supported-tokens', (req, res) => {
  try {
    const currentChain = process.env.chain || 'mainnet';
    
    return res.json({
      success: true,
      data: {
        chain: currentChain,
        tokens: TOKENS,
        tokenList: Object.keys(TOKENS),
        allChains: TOKEN_LISTS
      },
      message: 'You can use either token symbols (e.g., "USDC") or token addresses'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch supported tokens',
      message: error.message
    });
  }
});

/**
 * POST /api/route/batch-discover
 * Discover routes for multiple token pairs at once
 * 
 * Request Body:
 * {
 *   "pairs": [
 *     { "tokenIn": "USDC", "tokenOut": "WETH", "amountIn": "100" },
 *     { "tokenIn": "DAI", "tokenOut": "UNI", "amountIn": "50" }
 *   ]
 * }
 */
router.post('/batch-discover', async (req, res) => {
  try {
    const { pairs } = req.body;

    if (!pairs || !Array.isArray(pairs) || pairs.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request',
        message: 'pairs array is required and must contain at least one pair',
        expectedBody: {
          pairs: [
            { tokenIn: "USDC", tokenOut: "WETH", amountIn: "100" },
            { tokenIn: "DAI", tokenOut: "UNI", amountIn: "50" }
          ]
        }
      });
    }

    if (pairs.length > 10) {
      return res.status(400).json({
        success: false,
        error: 'Too many pairs',
        message: 'Maximum 10 pairs allowed per batch request'
      });
    }

    console.log(`\n🔍 Batch Route Discovery Request: ${pairs.length} pairs`);

    const results = await Promise.allSettled(
      pairs.map(async (pair, index) => {
        const { tokenIn, tokenOut, amountIn = "1" } = pair;
        
        if (!tokenIn || !tokenOut) {
          throw new Error(`Pair ${index + 1}: Both tokenIn and tokenOut are required`);
        }

        const tokenInAddress = resolveTokenAddress(tokenIn);
        const tokenOutAddress = resolveTokenAddress(tokenOut);

        if (!tokenInAddress || !tokenOutAddress) {
          throw new Error(`Pair ${index + 1}: Invalid token - ${tokenIn} or ${tokenOut}`);
        }

        const result = await discoverSwapRoute(tokenInAddress, tokenOutAddress, amountIn);
        
        return {
          pairIndex: index + 1,
          request: { tokenIn, tokenOut, amountIn },
          resolved: { tokenInAddress, tokenOutAddress },
          result
        };
      })
    );

    const successful = results
      .filter(r => r.status === 'fulfilled')
      .map(r => r.value);

    const failed = results
      .filter(r => r.status === 'rejected')
      .map((r, index) => ({
        pairIndex: index + 1,
        error: r.reason.message,
        request: pairs[index]
      }));

    return res.json({
      success: true,
      data: {
        successful,
        failed,
        summary: {
          total: pairs.length,
          successful: successful.length,
          failed: failed.length
        }
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Batch route discovery error:', error);
    return res.status(500).json({
      success: false,
      error: 'Batch route discovery failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * Helper function to resolve token symbol to address
 * @param {string} token - Token symbol or address
 * @returns {string|null} Token address or null if not found
 */
function resolveTokenAddress(token) {
  if (!token) return null;
  
  // If it's already an address (starts with 0x and is 42 characters)
  if (token.startsWith('0x') && token.length === 42) {
    return token;
  }
  
  // If it's a symbol, look it up in TOKENS
  const upperToken = token.toUpperCase();
  return TOKENS[upperToken] || null;
}

export default router;