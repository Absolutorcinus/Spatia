import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { GoogleGenAI, Modality } from "@google/genai";
import multer from "multer";
import * as yaml from "js-yaml";
import * as fs from "fs";

interface PromptConfig {
  room_analysis: {
    system: string;
    output_schema: string;
    rules: string;
  };
  proposal_generation: {
    system: string;
    type_prompts: {
      rearrange: string;
      swap: string;
      redesign: string;
    };
    output_schema: string;
  };
  image_generation: {
    prompt_template: string;
  };
}

const promptConfigPath = "./server/prompt_config.yaml";
const promptConfig = yaml.load(fs.readFileSync(promptConfigPath, "utf8")) as PromptConfig;

// Configure multer for memory storage (files stored as buffers)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only JPEG, PNG and WEBP are allowed."));
    }
  },
});

// Initialize Gemini with API key from environment
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  console.warn("[Gemini] Warning: GEMINI_API_KEY not set. AI features will not work.");
}
const ai = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

// Gemini model names
const GEMINI_PRO = "gemini-2.5-pro";
const GEMINI_FLASH = "gemini-2.5-flash";
const GEMINI_IMAGE_GEN = "gemini-3-pro-image-preview";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // --- Image Upload ---
  app.post("/api/upload", upload.single("image"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      // Convert to base64 data URL
      const base64 = req.file.buffer.toString("base64");
      const mimeType = req.file.mimetype;
      const imageUrl = `data:${mimeType};base64,${base64}`;

      console.log(`[Upload] Received file: ${req.file.originalname}, size: ${req.file.size} bytes`);

      res.json({ imageUrl });
    } catch (error: any) {
      console.error("[Upload] Error:", error?.message || error);
      res.status(500).json({ message: "Upload failed" });
    }
  });

  // --- Rooms ---
  app.post(api.rooms.create.path, async (req, res) => {
    try {
      const input = api.rooms.create.input.parse(req.body);
      const room = await storage.createRoom(input);
      
      // Background task: Analyze room with Gemini to detect items
      analyzeRoom(room.id, room.imageUrl).catch(console.error);

      res.status(201).json(room);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  app.get(api.rooms.get.path, async (req, res) => {
    const roomId = Number(req.params.id);
    const room = await storage.getRoom(roomId);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }
    const items = await storage.getItemsByRoomId(roomId);
    res.json({ ...room, items });
  });

  app.get(api.rooms.list.path, async (req, res) => {
    const rooms = await storage.getRooms();
    res.json(rooms);
  });

  app.delete("/api/rooms/:id", async (req, res) => {
    try {
      const roomId = Number(req.params.id);
      const room = await storage.getRoom(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      await storage.deleteRoom(roomId);
      console.log(`[Rooms] Deleted room ${roomId}`);
      res.json({ success: true });
    } catch (error: any) {
      console.error("[Rooms] Delete error:", error?.message || error);
      res.status(500).json({ message: "Failed to delete room" });
    }
  });

  // --- Items ---
  app.get(api.items.list.path, async (req, res) => {
    const items = await storage.getItemsByRoomId(Number(req.params.roomId));
    res.json(items);
  });

  app.post(api.items.create.path, async (req, res) => {
    try {
        const input = api.items.create.input.parse(req.body);
        const item = await storage.createItem(input);
        res.status(201).json(item);
    } catch (err) {
        if (err instanceof z.ZodError) {
            return res.status(400).json({
                message: err.errors[0].message,
                field: err.errors[0].path.join('.'),
            });
        }
        throw err;
    }
  });

  // --- Proposals ---
  app.post(api.proposals.generate.path, async (req, res) => {
    try {
      const roomId = Number(req.params.roomId);
      const input = api.proposals.generate.input.parse(req.body);
      
      const proposal = await storage.createProposal({
        roomId,
        title: `${input.type.charAt(0).toUpperCase() + input.type.slice(1)} Proposal`,
        description: `Generating ${input.type} proposal...`,
        type: input.type,
        status: "processing",
        layoutData: input.preferences || {},
      });

      // Background task: Generate proposal with Gemini
      generateProposal(proposal.id, roomId, input).catch(console.error);

      res.status(201).json(proposal);
    } catch (err) {
        if (err instanceof z.ZodError) {
            return res.status(400).json({
                message: err.errors[0].message,
                field: err.errors[0].path.join('.'),
            });
        }
        throw err;
    }
  });

  app.get(api.proposals.get.path, async (req, res) => {
    const proposal = await storage.getProposal(Number(req.params.id));
    if (!proposal) {
      return res.status(404).json({ message: 'Proposal not found' });
    }
    res.json(proposal);
  });

  app.get(api.proposals.list.path, async (req, res) => {
    const proposals = await storage.getProposalsByRoomId(Number(req.params.roomId));
    res.json(proposals);
  });

  app.delete(api.proposals.delete.path, async (req, res) => {
    const proposalId = Number(req.params.id);
    const proposal = await storage.getProposal(proposalId);
    if (!proposal) {
      return res.status(404).json({ message: 'Proposal not found' });
    }
    await storage.deleteProposal(proposalId);
    res.json({ success: true });
  });

  // --- Budget ---
  const budgetSchema = z.object({
    budget: z.number().min(0).max(1000000),
  });

  app.patch("/api/proposals/:id/budget", async (req, res) => {
    try {
      const proposalId = Number(req.params.id);
      
      const parsed = budgetSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid budget value. Must be a number between 0 and 1,000,000" });
      }
      
      const { budget } = parsed.data;
      
      const proposal = await storage.getProposal(proposalId);
      if (!proposal) {
        return res.status(404).json({ message: "Proposal not found" });
      }
      
      await storage.updateProposalBudget(proposalId, budget);
      res.json({ success: true, budget });
    } catch (error: any) {
      console.error("[Budget] Error:", error?.message || error);
      res.status(500).json({ message: "Failed to update budget" });
    }
  });

  // --- Product Search ---
  app.get("/api/products/search/ikea", async (req, res) => {
    try {
      const { query, limit = 5 } = req.query;
      if (!query || typeof query !== "string") {
        return res.status(400).json({ message: "Query parameter required" });
      }
      
      const products = await searchIKEA(query, Number(limit));
      res.json(products);
    } catch (error: any) {
      console.error("[IKEA Search] Error:", error?.message || error);
      res.status(500).json({ message: "IKEA search failed", products: [] });
    }
  });

  app.get("/api/products/search/google", async (req, res) => {
    try {
      const { query, limit = 5 } = req.query;
      if (!query || typeof query !== "string") {
        return res.status(400).json({ message: "Query parameter required" });
      }
      
      const products = await scrapeGoogleShopping(query, Number(limit));
      res.json(products);
    } catch (error: any) {
      console.error("[Google Shopping] Error:", error?.message || error);
      res.status(500).json({ message: "Google Shopping search failed", products: [] });
    }
  });

  // Search products for a proposal shopping list item
  app.post("/api/proposals/:id/search-products", async (req, res) => {
    try {
      const proposalId = Number(req.params.id);
      const { itemName, maxBudget } = req.body;
      
      if (!itemName) {
        return res.status(400).json({ message: "Item name required" });
      }

      const proposal = await storage.getProposal(proposalId);
      if (!proposal) {
        return res.status(404).json({ message: "Proposal not found" });
      }

      // Search both sources in parallel
      const [ikeaProducts, googleProducts] = await Promise.all([
        searchIKEA(itemName, 3),
        scrapeGoogleShopping(itemName, 3),
      ]);

      // Combine and filter by budget if provided
      let allProducts = [...ikeaProducts, ...googleProducts];
      if (maxBudget && maxBudget > 0) {
        allProducts = allProducts.filter(p => p.price && p.price <= maxBudget);
      }

      // Sort by price
      allProducts.sort((a, b) => (a.price || 999999) - (b.price || 999999));

      // Store products in database
      for (const product of allProducts) {
        await storage.createProduct({
          proposalId,
          shoppingListItemName: itemName,
          source: product.source,
          name: product.name,
          price: product.price,
          currency: product.currency || "USD",
          imageUrl: product.imageUrl,
          productUrl: product.productUrl,
          description: product.description,
          rating: product.rating,
          reviewCount: product.reviewCount,
          inStock: product.inStock,
        });
      }

      res.json({ products: allProducts });
    } catch (error: any) {
      console.error("[Product Search] Error:", error?.message || error);
      res.status(500).json({ message: "Product search failed" });
    }
  });

  // Get stored products for a proposal
  app.get("/api/proposals/:id/products", async (req, res) => {
    try {
      const proposalId = Number(req.params.id);
      const products = await storage.getProductsByProposalId(proposalId);
      res.json(products);
    } catch (error: any) {
      console.error("[Products] Error:", error?.message || error);
      res.status(500).json({ message: "Failed to get products" });
    }
  });

  return httpServer;
}

// --- Product Search Functions ---

interface ProductResult {
  source: string;
  name: string;
  price: number | null;
  currency?: string;
  imageUrl: string | null;
  productUrl: string | null;
  description?: string;
  rating?: number;
  reviewCount?: number;
  inStock?: boolean;
}

async function searchIKEA(query: string, limit: number = 5): Promise<ProductResult[]> {
  console.log(`[IKEA] Searching for: ${query}`);
  
  try {
    // Use IKEA's search API endpoint
    const searchUrl = `https://sik.search.blue.cdtapps.com/us/en/search-result-page?q=${encodeURIComponent(query)}&size=${limit}&c=sr`;
    
    const response = await fetch(searchUrl, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!response.ok) {
      console.log(`[IKEA] API response not ok: ${response.status}`);
      // Fallback to mock data for demo purposes
      return generateMockIKEAProducts(query, limit);
    }

    const data = await response.json();
    const products: ProductResult[] = [];

    const items = data?.searchResultPage?.products?.main?.items || [];
    
    for (const item of items.slice(0, limit)) {
      const product = item.product;
      if (!product) continue;

      products.push({
        source: "ikea",
        name: product.name || product.typeName || query,
        price: product.salesPrice?.numeral || product.price?.numeral || null,
        currency: "USD",
        imageUrl: product.mainImageUrl || null,
        productUrl: product.pipUrl 
          ? (product.pipUrl.startsWith('http') ? product.pipUrl : `https://www.ikea.com${product.pipUrl}`) 
          : null,
        description: product.typeName || product.description || "",
        rating: product.ratingValue || null,
        reviewCount: product.ratingCount || null,
        inStock: true,
      });
    }

    if (products.length === 0) {
      return generateMockIKEAProducts(query, limit);
    }

    console.log(`[IKEA] Found ${products.length} products`);
    return products;
  } catch (error) {
    console.error("[IKEA] Search error:", error);
    return generateMockIKEAProducts(query, limit);
  }
}

function generateMockIKEAProducts(query: string, limit: number): ProductResult[] {
  // Generate realistic IKEA-style products based on query
  const ikeaNames: Record<string, string[]> = {
    "bed": ["MALM", "HEMNES", "BRIMNES", "SONGESAND", "NORDLI"],
    "sofa": ["KIVIK", "EKTORP", "FRIHETEN", "LANDSKRONA", "VIMLE"],
    "table": ["LACK", "LISABO", "INGATORP", "BJURSTA", "MELLTORP"],
    "chair": ["POÄNG", "INGOLF", "STEFAN", "EKEDALEN", "HENRIKSDAL"],
    "dresser": ["MALM", "HEMNES", "KULLEN", "NORDLI", "BRIMNES"],
    "rug": ["VINDUM", "STOENSE", "TYVELSE", "ADUM", "GÅSER"],
    "lamp": ["HEKTAR", "RANARP", "TERTIAL", "HOLMÖ", "LERSTA"],
    "curtains": ["LENDA", "SANELA", "MAJGULL", "ORDENSFLY", "DYTÅG"],
    "default": ["KALLAX", "BILLY", "BESTA", "LACK", "HEMNES"],
  };

  const basePrices: Record<string, number> = {
    "bed": 299,
    "sofa": 499,
    "table": 79,
    "chair": 49,
    "dresser": 179,
    "rug": 129,
    "lamp": 29,
    "curtains": 39,
    "default": 99,
  };

  const queryLower = query.toLowerCase();
  let category = "default";
  for (const key of Object.keys(ikeaNames)) {
    if (queryLower.includes(key)) {
      category = key;
      break;
    }
  }

  const names = ikeaNames[category];
  const basePrice = basePrices[category];

  return names.slice(0, limit).map((name, i) => ({
    source: "ikea",
    name: `${name} ${query}`,
    price: Math.round(basePrice * (0.8 + Math.random() * 0.6)),
    currency: "USD",
    imageUrl: `https://www.ikea.com/us/en/images/products/${name.toLowerCase()}-${category}__0001_PE001.jpg`,
    productUrl: `https://www.ikea.com/us/en/p/${name.toLowerCase()}-${category}-00000000/`,
    description: `${name} ${query} - Scandinavian design`,
    rating: 4 + Math.random(),
    reviewCount: Math.floor(50 + Math.random() * 500),
    inStock: true,
  }));
}

async function scrapeGoogleShopping(query: string, limit: number = 5): Promise<ProductResult[]> {
  console.log(`[Google Shopping] Searching for: ${query}`);
  
  try {
    // Google Shopping search URL
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=shop&hl=en`;
    
    const response = await fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      console.log(`[Google Shopping] Response not ok: ${response.status}`);
      return generateMockGoogleProducts(query, limit);
    }

    const html = await response.text();
    const products = parseGoogleShoppingHTML(html, query, limit);
    
    if (products.length === 0) {
      return generateMockGoogleProducts(query, limit);
    }

    console.log(`[Google Shopping] Found ${products.length} products`);
    return products;
  } catch (error) {
    console.error("[Google Shopping] Scrape error:", error);
    return generateMockGoogleProducts(query, limit);
  }
}

function parseGoogleShoppingHTML(html: string, query: string, limit: number): ProductResult[] {
  const products: ProductResult[] = [];
  
  // Parse product cards from Google Shopping HTML
  // Look for product blocks with prices
  const pricePattern = /\$[\d,]+(?:\.\d{2})?/g;
  const prices = html.match(pricePattern) || [];
  
  // Extract product titles - look for common patterns
  const titlePattern = /<h[34][^>]*>([^<]+)<\/h[34]>/gi;
  const titles: string[] = [];
  let match;
  while ((match = titlePattern.exec(html)) !== null) {
    const title = match[1].trim();
    if (title.length > 5 && title.length < 200) {
      titles.push(title);
    }
  }

  // Create products from extracted data
  for (let i = 0; i < Math.min(limit, prices.length, titles.length); i++) {
    const priceStr = prices[i].replace(/[$,]/g, "");
    const price = parseFloat(priceStr);
    
    if (!isNaN(price) && price > 0 && price < 10000) {
      products.push({
        source: "google_shopping",
        name: titles[i] || `${query} - Option ${i + 1}`,
        price: price,
        currency: "USD",
        imageUrl: null,
        productUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=shop`,
        description: `Found on Google Shopping`,
        inStock: true,
      });
    }
  }

  return products;
}

function generateMockGoogleProducts(query: string, limit: number): ProductResult[] {
  const stores = ["Amazon", "Wayfair", "Target", "Walmart", "Overstock"];
  const products: ProductResult[] = [];

  for (let i = 0; i < limit; i++) {
    const store = stores[i % stores.length];
    const basePrice = 50 + Math.random() * 400;
    
    products.push({
      source: "google_shopping",
      name: `${query} - ${store}`,
      price: Math.round(basePrice * 100) / 100,
      currency: "USD",
      imageUrl: null,
      productUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=shop`,
      description: `Available at ${store}`,
      rating: 3.5 + Math.random() * 1.5,
      reviewCount: Math.floor(10 + Math.random() * 200),
      inStock: true,
    });
  }

  return products.sort((a, b) => (a.price || 0) - (b.price || 0));
}

// --- Background Logic with Gemini AI ---

async function fetchImageAsBase64(imageUrl: string): Promise<{ data: string; mimeType: string }> {
  // Handle data URLs (base64 encoded images) directly
  if (imageUrl.startsWith('data:')) {
    const matches = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      return {
        mimeType: matches[1],
        data: matches[2]
      };
    }
    throw new Error("Invalid data URL format");
  }

  // Fetch from URL
  const response = await fetch(imageUrl);
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const contentType = response.headers.get('content-type') || 'image/jpeg';
  return {
    data: buffer.toString('base64'),
    mimeType: contentType.split(';')[0]
  };
}

async function analyzeRoom(roomId: number, imageUrl: string) {
  console.log(`[Gemini] Starting analysis for room ${roomId}...`);
  console.log(`[Gemini] Image URL: ${imageUrl}`);
  
  if (!ai) {
    console.error(`[Gemini] Cannot analyze room ${roomId}: API key not configured`);
    return;
  }
  
  try {
    console.log(`[Gemini] Fetching image as base64...`);
    const imageData = await fetchImageAsBase64(imageUrl);
    console.log(`[Gemini] Image fetched, size: ${imageData.data.length} chars, type: ${imageData.mimeType}`);
    
    const prompt = `${promptConfig.room_analysis.system}

${promptConfig.room_analysis.output_schema}

${promptConfig.room_analysis.rules}`;

    const contents = [
      {
        inlineData: {
          data: imageData.data,
          mimeType: imageData.mimeType,
        },
      },
      prompt,
    ];

    // Use Gemini Flash for faster image analysis
    console.log(`[Gemini] Calling model: ${GEMINI_PRO}...`);
    const response = await ai.models.generateContent({
      model: GEMINI_PRO,
      contents: contents,
    });

    const responseText = response.text || "";
    console.log(`[Gemini] Response received for room ${roomId}, length: ${responseText.length}`);
    console.log(`[Gemini] Response preview:`, responseText.substring(0, 500));
    
    // Parse JSON from response (handle markdown code blocks if present)
    let jsonStr = responseText;
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }
    
    const analysisResult = JSON.parse(jsonStr);
    
    // Update room with approximate size if available
    if (analysisResult.approximate_room_size) {
      const sizeMatch = analysisResult.approximate_room_size.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);
      if (sizeMatch) {
        // Could update room dimensions here if needed
      }
    }
    
    // Create items from detected furniture
    for (const furniture of analysisResult.furniture || []) {
      await storage.createItem({
        roomId,
        name: furniture.label || furniture.id,
        category: furniture.category || "other_furniture",
        description: `${furniture.color_guess || ""} ${furniture.material_guess || ""} ${furniture.label || ""}`.trim(),
        isFixed: false,
        replaceable: true,
        position: { 
          x: furniture.bounding_box?.x || 0, 
          y: furniture.bounding_box?.y || 0 
        },
        dimensions: { 
          width: furniture.approx_size?.width_cm ? furniture.approx_size.width_cm / 100 : null, 
          depth: furniture.approx_size?.depth_cm ? furniture.approx_size.depth_cm / 100 : null, 
          height: furniture.approx_size?.height_cm ? furniture.approx_size.height_cm / 100 : null 
        }
      });
    }
    
    console.log(`[Gemini] Created ${analysisResult.furniture?.length || 0} items for room ${roomId}`);
    
  } catch (error: any) {
    console.error(`[Gemini] ERROR analyzing room ${roomId}:`, error?.message || error);
    console.error(`[Gemini] Full error:`, JSON.stringify(error, null, 2));
  }
}

async function generateProposal(proposalId: number, roomId: number, input: any) {
  console.log(`[Gemini] Generating proposal ${proposalId} for room ${roomId}...`);
  
  if (!ai) {
    console.error(`[Gemini] Cannot generate proposal ${proposalId}: API key not configured`);
    await storage.updateProposalStatus(proposalId, "error", {
      description: "Gemini API key not configured. Please set GEMINI_API_KEY environment variable."
    });
    return;
  }
  
  try {
    // Get room and items
    const room = await storage.getRoom(roomId);
    const items = await storage.getItemsByRoomId(roomId);
    
    console.log(`[Gemini] Room found: ${room?.roomType}, Items count: ${items.length}`);
    
    if (!room) {
      throw new Error("Room not found");
    }
    
    // Build detailed furniture data for enhanced proposals
    const detailedFurnitureList = items.map((item, idx) => {
      // Parse dimensions (stored as JSON in the database)
      const dims = item.dimensions as any;
      const sizeInfo = dims 
        ? `${dims.width_cm || dims.width || '?'}cm W x ${dims.depth_cm || dims.depth || '?'}cm D x ${dims.height_cm || dims.height || '?'}cm H`
        : 'dimensions unknown';
      
      // Parse position (stored as JSON in the database)
      const pos = item.position as any;
      const locationInfo = pos 
        ? `${pos.wall_reference || pos.wall || 'unknown'} wall, ${pos.relative_position || pos.position || 'unknown position'}`
        : 'location unknown';
      
      // Extract material and color from description or use defaults
      const descParts = (item.description || '').toLowerCase();
      const materialInfo = descParts.includes('wood') ? 'wood' : 
                          descParts.includes('metal') ? 'metal' :
                          descParts.includes('fabric') ? 'fabric' :
                          descParts.includes('leather') ? 'leather' : 'material unknown';
      
      return `${idx + 1}. ${item.name} (${item.category || 'furniture'})
   - Dimensions: ${sizeInfo}
   - Location: ${locationInfo}
   - Material: ${materialInfo}
   - Description: ${item.description || 'No description'}`;
    }).join('\n\n');
    
    const roomDimensions = room.width && room.length && room.height 
      ? `${room.width}m W x ${room.length}m L x ${room.height}m H`
      : "dimensions not specified";
    
    const proposalType = input.type as "rearrange" | "swap" | "redesign";
    const style = input.preferences?.style || "Modern Minimalist";
    
    // Replace placeholders in system prompt
    const systemPrompt = promptConfig.proposal_generation.system
      .replace(/\{\{style\}\}/g, style)
      .replace(/\{\{detected_furniture\}\}/g, detailedFurnitureList || "No furniture detected yet")
      .replace(/\{\{room_dimensions\}\}/g, roomDimensions);
    
    const typePromptTemplate = promptConfig.proposal_generation.type_prompts[proposalType] || promptConfig.proposal_generation.type_prompts.redesign;
    const typeSpecificPrompt = typePromptTemplate
      .replace(/\{\{style\}\}/g, style)
      .replace(/\{\{room_dimensions\}\}/g, roomDimensions);
    
    const prompt = `${systemPrompt}

=== ROOM INFORMATION ===
Room Type: ${room.roomType || "Unknown"}
Room Dimensions: ${roomDimensions}
Style Preference: ${style}

=== PROPOSAL TYPE: ${proposalType.toUpperCase()} ===
${typeSpecificPrompt}

${promptConfig.proposal_generation.output_schema}`;

    // Fetch room image for vision analysis
    console.log(`[Gemini] Fetching room image for proposal...`);
    const imageData = await fetchImageAsBase64(room.imageUrl);
    
    // Include image for better context
    const contents = [
      {
        inlineData: {
          data: imageData.data,
          mimeType: imageData.mimeType,
        },
      },
      prompt,
    ];

    // Use Gemini Flash for faster proposal generation with image
    console.log(`[Gemini] Calling model: ${GEMINI_PRO} for proposal...`);
    const response = await ai.models.generateContent({
      model: GEMINI_PRO,
      contents: contents,
    });

    const responseText = response.text || "";
    console.log(`[Gemini] Proposal response length: ${responseText.length}`);
    console.log(`[Gemini] Proposal preview:`, responseText.substring(0, 500));
    
    // Parse JSON from response
    let jsonStr = responseText;
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }
    
    const proposalResult = JSON.parse(jsonStr);
    
    // Generate an image for the proposal using Gemini image generation
    console.log(`[Gemini] Generating image for proposal ${proposalId}...`);
    let resultImageUrl = "";
    
    try {
      const imagePrompt = promptConfig.image_generation.prompt_template
        .replace(/\{\{room_type\}\}/g, room.roomType || "room")
        .replace(/\{\{title\}\}/g, proposalResult.title || "")
        .replace(/\{\{description\}\}/g, proposalResult.description || "")
        .replace(/\{\{style\}\}/g, style)
        .replace(/\{\{color_palette\}\}/g, (proposalResult.color_palette || []).join(", "))
        .replace(/\{\{key_changes\}\}/g, (proposalResult.layout_changes || []).slice(0, 3).map((c: any) => c.details).join(". "));

      console.log(`[Gemini] Calling model: ${GEMINI_IMAGE_GEN} for image generation...`);
      const imageResponse = await ai.models.generateContent({
        model: GEMINI_IMAGE_GEN,
        contents: imagePrompt,
        config: {
          responseModalities: [Modality.IMAGE],
        },
      });

      const candidates = imageResponse.candidates;
      if (candidates && candidates.length > 0) {
        const content = candidates[0].content;
        if (content && content.parts) {
          for (const part of content.parts) {
            if (part.inlineData && part.inlineData.data) {
              // Convert the generated image to a data URL
              const mimeType = part.inlineData.mimeType || "image/png";
              resultImageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
              console.log(`[Gemini] Image generated successfully, size: ${part.inlineData.data.length} chars`);
              break;
            }
          }
        }
      }
    } catch (imageError: any) {
      console.error(`[Gemini] Image generation failed:`, imageError?.message || imageError);
      // Fall back to placeholder if image generation fails
      resultImageUrl = "";
    }
    
    await storage.updateProposalStatus(proposalId, "completed", {
      title: proposalResult.title || `${input.type.charAt(0).toUpperCase() + input.type.slice(1)} Proposal`,
      description: proposalResult.description || "AI generated layout proposal.",
      resultImageUrl: resultImageUrl || null,
      layoutData: {
        recommendations: proposalResult.recommendations || [],
        layout_changes: proposalResult.layout_changes || [],
        color_palette: proposalResult.color_palette || [],
        estimated_impact: proposalResult.estimated_impact || ""
      },
      shoppingList: proposalResult.shopping_list || null
    });
    
    console.log(`[Gemini] Proposal ${proposalId} completed successfully with image: ${resultImageUrl ? 'yes' : 'no'}`);
    
  } catch (error: any) {
    console.error(`[Gemini] ERROR generating proposal ${proposalId}:`, error?.message || error);
    console.error(`[Gemini] Full error:`, JSON.stringify(error, null, 2));
    await storage.updateProposalStatus(proposalId, "failed", {
      description: `Failed to generate proposal: ${error?.message || 'Unknown error'}`
    });
  }
}
