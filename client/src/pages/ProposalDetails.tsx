import { useRoute, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { LayoutProposal, JOB_STATUS, ShoppingListItem } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, CheckCircle2, AlertCircle, Lightbulb } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ShoppingList } from "@/components/ShoppingList";

export default function ProposalDetails() {
  const [, params] = useRoute("/proposals/:id");
  const proposalId = parseInt(params?.id || "0");

  const { data: proposal, isLoading, error } = useQuery<LayoutProposal>({
    queryKey: ['/api/proposals', proposalId],
    refetchInterval: (query) => {
      const data = query.state.data as LayoutProposal | undefined;
      if (data?.status === JOB_STATUS.PROCESSING || data?.status === JOB_STATUS.PENDING) {
        return 2000;
      }
      return false;
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center">
        <AlertCircle className="w-12 h-12 text-destructive" />
        <h1 className="text-2xl font-bold">Proposal not found</h1>
        <Link href="/">
          <Button variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" /> Go Home
          </Button>
        </Link>
      </div>
    );
  }

  const isPending = proposal.status === JOB_STATUS.PENDING || proposal.status === JOB_STATUS.PROCESSING;
  const isFailed = proposal.status === JOB_STATUS.FAILED;
  const layoutData = proposal.layoutData as { recommendations?: string[] } | null;

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border/50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/rooms/${proposal.roomId}`}>
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display font-bold text-lg leading-none">{proposal.title}</h1>
              <p className="text-xs text-muted-foreground">
                {proposal.createdAt 
                  ? formatDistanceToNow(new Date(proposal.createdAt), { addSuffix: true })
                  : 'Just now'}
              </p>
            </div>
          </div>
          
          <Badge 
            className={`capitalize ${
              isPending ? 'bg-yellow-500' : 
              isFailed ? 'bg-destructive' : 
              'bg-primary'
            }`}
          >
            {proposal.status}
          </Badge>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        {isPending ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-16 h-16 animate-spin text-primary mb-6" />
            <h2 className="text-2xl font-bold mb-2">Generating Your Design</h2>
            <p className="text-muted-foreground text-center max-w-md">
              Our AI is analyzing your room and creating a personalized layout. 
              This usually takes a few seconds...
            </p>
          </div>
        ) : isFailed ? (
          <div className="flex flex-col items-center justify-center py-20">
            <AlertCircle className="w-16 h-16 text-destructive mb-6" />
            <h2 className="text-2xl font-bold mb-2">Generation Failed</h2>
            <p className="text-muted-foreground text-center max-w-md mb-6">
              Something went wrong while generating your design. Please try again.
            </p>
            <Link href={`/rooms/${proposal.roomId}`}>
              <Button>Try Again</Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Result Image */}
            <div className="space-y-4">
              <div className="relative rounded-2xl overflow-hidden shadow-lg border border-border/50">
                {proposal.resultImageUrl ? (
                  <img 
                    src={proposal.resultImageUrl} 
                    alt="Generated Layout" 
                    className="w-full h-auto object-cover"
                  />
                ) : (
                  <div className="aspect-video bg-muted flex items-center justify-center text-muted-foreground">
                    No preview available
                  </div>
                )}
                <div className="absolute top-4 left-4">
                  <Badge className="bg-primary text-primary-foreground shadow-md capitalize">
                    {proposal.type}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Details */}
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-primary" />
                    Description
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">
                    {proposal.description || "AI generated layout proposal based on your room configuration."}
                  </p>
                </CardContent>
              </Card>

              {layoutData?.recommendations && layoutData.recommendations.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Lightbulb className="w-5 h-5 text-yellow-500" />
                      Recommendations
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-3">
                      {layoutData.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                          <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0">
                            {i + 1}
                          </span>
                          <span className="text-sm">{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}

              {proposal.shoppingList && Array.isArray(proposal.shoppingList) && (
                <ShoppingList 
                  proposalId={proposalId}
                  shoppingList={proposal.shoppingList as ShoppingListItem[]}
                  currentBudget={proposal.budget}
                />
              )}

              <div className="flex gap-4">
                <Link href={`/rooms/${proposal.roomId}`} className="flex-1">
                  <Button variant="outline" className="w-full">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Room
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
