import { useState, useEffect, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { 
  ShoppingCart, 
  DollarSign, 
  Search, 
  ExternalLink, 
  Star, 
  Loader2,
  Check,
  Package
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ShoppingListItem, Product } from "@shared/schema";

interface ShoppingListProps {
  proposalId: number;
  shoppingList: ShoppingListItem[];
  currentBudget?: number | null;
}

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

export function ShoppingList({ proposalId, shoppingList, currentBudget }: ShoppingListProps) {
  const [budget, setBudget] = useState<number>(currentBudget || 2000);
  const [searchingItem, setSearchingItem] = useState<string | null>(null);
  const [freshSearchProducts, setFreshSearchProducts] = useState<Record<string, ProductResult[]>>({});

  const { data: storedProducts } = useQuery<Product[]>({
    queryKey: ['/api/proposals', proposalId, 'products'],
  });

  // Combine stored products with fresh search results
  const itemProducts = useMemo(() => {
    const productsMap: Record<string, ProductResult[]> = { ...freshSearchProducts };
    
    // Group stored products by their search item name
    if (storedProducts && storedProducts.length > 0) {
      for (const product of storedProducts) {
        const itemName = product.searchItemName || "Unknown";
        if (!productsMap[itemName]) {
          productsMap[itemName] = [];
        }
        // Only add if not already in fresh search results
        if (!freshSearchProducts[itemName]) {
          productsMap[itemName].push({
            source: product.source,
            name: product.name,
            price: product.price ? Number(product.price) : null,
            currency: product.currency || "USD",
            imageUrl: product.imageUrl,
            productUrl: product.productUrl,
            description: product.description || undefined,
            rating: product.rating ? Number(product.rating) : undefined,
            reviewCount: product.reviewCount || undefined,
            inStock: product.inStock ?? undefined,
          });
        }
      }
    }
    
    return productsMap;
  }, [storedProducts, freshSearchProducts]);

  const budgetMutation = useMutation({
    mutationFn: async (newBudget: number) => {
      await apiRequest("PATCH", `/api/proposals/${proposalId}/budget`, { budget: newBudget });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/proposals', proposalId] });
    },
  });

  const searchMutation = useMutation({
    mutationFn: async ({ itemName, maxBudget }: { itemName: string; maxBudget?: number }) => {
      const response = await apiRequest("POST", `/api/proposals/${proposalId}/search-products`, {
        itemName,
        maxBudget,
      });
      return response.json();
    },
    onSuccess: (data, variables) => {
      setFreshSearchProducts(prev => ({
        ...prev,
        [variables.itemName]: data.products,
      }));
      setSearchingItem(null);
      queryClient.invalidateQueries({ queryKey: ['/api/proposals', proposalId, 'products'] });
    },
    onError: () => {
      setSearchingItem(null);
    },
  });

  const handleSearchProducts = (itemName: string) => {
    setSearchingItem(itemName);
    searchMutation.mutate({ itemName, maxBudget: budget });
  };

  const handleBudgetChange = (value: number[]) => {
    setBudget(value[0]);
  };

  const handleBudgetSave = () => {
    budgetMutation.mutate(budget);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "essential":
        return "bg-red-500/10 text-red-500 border-red-500/20";
      case "recommended":
        return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20";
      case "optional":
        return "bg-green-500/10 text-green-500 border-green-500/20";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getSourceBadge = (source: string) => {
    if (source === "ikea") {
      return <Badge className="bg-blue-600 text-white text-xs">IKEA</Badge>;
    }
    return <Badge className="bg-orange-500 text-white text-xs">Google</Badge>;
  };

  const calculateTotal = () => {
    let total = 0;
    for (const item of shoppingList) {
      const products = itemProducts[item.item] || [];
      if (products.length > 0 && products[0].price) {
        total += products[0].price;
      }
    }
    return total;
  };

  const totalEstimate = calculateTotal();

  return (
    <Card data-testid="shopping-list-card">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            Shopping List
          </div>
          {totalEstimate > 0 && (
            <Badge 
              className={totalEstimate <= budget ? "bg-green-500" : "bg-red-500"}
              data-testid="total-estimate-badge"
            >
              Est. Total: ${totalEstimate.toFixed(2)}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="p-4 bg-muted/50 rounded-lg space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium">Your Budget</span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-24 h-8 text-right"
                data-testid="input-budget"
              />
              <Button 
                size="sm" 
                onClick={handleBudgetSave}
                disabled={budgetMutation.isPending}
                data-testid="button-save-budget"
              >
                {budgetMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              </Button>
            </div>
          </div>
          <Slider
            value={[budget]}
            onValueChange={handleBudgetChange}
            max={10000}
            min={100}
            step={50}
            className="w-full"
            data-testid="slider-budget"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>$100</span>
            <span>$10,000</span>
          </div>
        </div>

        <div className="space-y-4">
          {shoppingList.map((item, index) => {
            const products = itemProducts[item.item] || [];
            const isSearching = searchingItem === item.item;
            
            return (
              <div 
                key={index} 
                className="border rounded-lg overflow-hidden"
                data-testid={`shopping-item-${index}`}
              >
                <div className="p-4 bg-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Package className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-medium">{item.item}</span>
                        <Badge 
                          variant="outline" 
                          className={getPriorityColor(item.priority)}
                        >
                          {item.priority}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSearchProducts(item.item)}
                      disabled={isSearching}
                      className="shrink-0"
                      data-testid={`button-search-${index}`}
                    >
                      {isSearching ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Search className="w-4 h-4 mr-1" />
                          Find
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {products.length > 0 && (
                  <div className="border-t bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground mb-2">
                      {products.length} products found
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {products.slice(0, 6).map((product, pIndex) => (
                        <div
                          key={pIndex}
                          className="bg-card border rounded-md p-3 space-y-2"
                          data-testid={`product-${index}-${pIndex}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            {getSourceBadge(product.source)}
                            {product.price && (
                              <span className="font-bold text-primary">
                                ${product.price.toFixed(2)}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium line-clamp-2">
                            {product.name}
                          </p>
                          {product.rating && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                              <span>{product.rating.toFixed(1)}</span>
                              {product.reviewCount && (
                                <span>({product.reviewCount})</span>
                              )}
                            </div>
                          )}
                          {product.productUrl && (
                            <a
                              href={product.productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                              data-testid={`link-product-${index}-${pIndex}`}
                            >
                              View <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {shoppingList.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>No items in shopping list</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
