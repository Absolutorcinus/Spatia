import { useEffect, useState } from "react";
import { useRoute, Link } from "wouter";
import { useRoom } from "@/hooks/use-rooms";
import { useProposals, useGenerateProposal } from "@/hooks/use-proposals";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ProposalCard } from "@/components/ProposalCard";
import { Loader2, ArrowLeft, Wand2, Sofa, Move, RotateCw, PlusCircle, Maximize2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function RoomDetails() {
  const [, params] = useRoute("/rooms/:id");
  const roomId = parseInt(params?.id || "0");
  
  const { data: room, isLoading: roomLoading, error: roomError } = useRoom(roomId);
  const { data: proposals, isLoading: proposalsLoading } = useProposals(roomId);
  const { mutate: generate, isPending: isGenerating } = useGenerateProposal(roomId);

  const [activeTab, setActiveTab] = useState("proposals");
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<"rearrange" | "swap" | "redesign">("redesign");

  const handleGenerate = () => {
    generate({
      type: selectedType,
      preferences: {
        style: "Modern Minimalist", // Default for now
      }
    }, {
      onSuccess: () => setGenerateDialogOpen(false)
    });
  };

  if (roomLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>;
  }

  if (roomError || !room) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-2xl font-bold">Room not found</h1>
        <Link href="/">
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Go Home</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border/50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display font-bold text-lg leading-none">{room.roomType || "Untitled Room"}</h1>
              <p className="text-xs text-muted-foreground">ID: #{room.id}</p>
            </div>
          </div>
          
          <Dialog open={generateDialogOpen} onOpenChange={setGenerateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="shadow-md hover:shadow-lg transition-all">
                <Wand2 className="mr-2 h-4 w-4" />
                Generate New Design
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Proposal</DialogTitle>
                <DialogDescription>
                  Choose how you want AI to redesign your room.
                </DialogDescription>
              </DialogHeader>
              
              <div className="space-y-6 py-4">
                <div className="space-y-2">
                  <Label>Design Type</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'rearrange', icon: Move, label: 'Rearrange' },
                      { id: 'swap', icon: RotateCw, label: 'Swap Items' },
                      { id: 'redesign', icon: Wand2, label: 'Full Redesign' }
                    ].map((type) => (
                      <div 
                        key={type.id}
                        onClick={() => setSelectedType(type.id as any)}
                        className={`cursor-pointer rounded-xl border-2 p-3 flex flex-col items-center gap-2 text-center transition-all ${
                          selectedType === type.id 
                            ? 'border-primary bg-primary/5 text-primary' 
                            : 'border-border hover:border-primary/50 text-muted-foreground'
                        }`}
                      >
                        <type.icon className="w-6 h-6" />
                        <span className="text-xs font-semibold">{type.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedType === 'redesign' && (
                  <div className="space-y-2">
                    <Label>Style Preference</Label>
                    <Select defaultValue="Modern Minimalist">
                      <SelectTrigger>
                        <SelectValue placeholder="Select style" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Modern Minimalist">Modern Minimalist</SelectItem>
                        <SelectItem value="Scandi">Scandinavian</SelectItem>
                        <SelectItem value="Industrial">Industrial</SelectItem>
                        <SelectItem value="Bohemian">Bohemian</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button onClick={handleGenerate} disabled={isGenerating} className="w-full">
                  {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                  Start Generation
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Room Image & Info */}
        <div className="lg:col-span-1 space-y-6">
          <div className="relative rounded-2xl overflow-hidden shadow-lg border border-border/50 group">
            <img src={room.imageUrl} alt="Original Room" className="w-full h-auto object-cover" />
            <div className="absolute top-4 left-4">
              <Badge className="bg-black/60 text-white backdrop-blur-md border-0">Original</Badge>
            </div>
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Button variant="secondary" size="sm">
                <Maximize2 className="mr-2 h-4 w-4" /> View Full
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-6">
              <h3 className="font-bold text-lg mb-4 flex items-center">
                <Sofa className="w-5 h-5 mr-2 text-primary" />
                Detected Items
              </h3>
              
              {room.items && room.items.length > 0 ? (
                <ul className="space-y-3">
                  <AnimatePresence>
                    {room.items.map((item, i) => (
                      <motion.li 
                        key={item.id || i}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50 text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-md bg-white border flex items-center justify-center text-muted-foreground font-bold text-xs">
                            {i + 1}
                          </div>
                          <div>
                            <span className="font-medium">{item.name}</span>
                            {item.description && (
                              <p className="text-xs text-muted-foreground">{item.description}</p>
                            )}
                          </div>
                        </div>
                        <Badge variant="outline" className="text-xs bg-white/50">{item.category}</Badge>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <div className="text-center py-8 border-2 border-dashed rounded-xl">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                    className="inline-block mb-3"
                  >
                    <Loader2 className="w-8 h-8 text-primary" />
                  </motion.div>
                  <p className="text-sm font-medium text-foreground">AI is analyzing your room...</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Detecting furniture with Gemini 3 Pro
                  </p>
                  <div className="mt-4 text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 text-left">
                    <p className="font-mono">Status: Processing image...</p>
                    <p className="font-mono mt-1">Model: gemini-3-pro-preview</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Proposals & Content */}
        <div className="lg:col-span-2">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-8 bg-muted/50 p-1 rounded-full">
              <TabsTrigger value="proposals" className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm">Generated Proposals</TabsTrigger>
              <TabsTrigger value="history" className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm" disabled>History (Coming Soon)</TabsTrigger>
            </TabsList>
            
            <TabsContent value="proposals" className="mt-0">
              {proposalsLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
                  <p className="text-muted-foreground">Loading your designs...</p>
                </div>
              ) : proposals && proposals.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {proposals.map((proposal) => (
                    <motion.div 
                      key={proposal.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3 }}
                    >
                      <ProposalCard proposal={proposal} />
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed">
                  <Wand2 className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                  <h3 className="text-xl font-bold mb-2">No designs yet</h3>
                  <p className="text-muted-foreground mb-6 text-center max-w-sm">
                    Ready to see your room in a new light? Generate your first design proposal now.
                  </p>
                  <Button onClick={() => setGenerateDialogOpen(true)} variant="secondary">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Create First Design
                  </Button>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
