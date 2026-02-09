import { LayoutProposal, JOB_STATUS } from "@shared/schema";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight, CheckCircle2, AlertCircle, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { useDeleteProposal } from "@/hooks/use-proposals";

interface ProposalCardProps {
  proposal: LayoutProposal;
}

export function ProposalCard({ proposal }: ProposalCardProps) {
  const isPending = proposal.status === JOB_STATUS.PENDING || proposal.status === JOB_STATUS.PROCESSING;
  const isFailed = proposal.status === JOB_STATUS.FAILED;
  const { mutate: deleteProposal, isPending: isDeleting } = useDeleteProposal(proposal.roomId);

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this proposal?")) {
      deleteProposal(proposal.id);
    }
  };

  return (
    <Card className="overflow-hidden border transition-all duration-300 hover:border-primary/50 hover:shadow-lg group">
      <div className="relative aspect-[4/3] w-full bg-muted/30 flex items-center justify-center overflow-hidden">
        {isPending ? (
          <div className="flex flex-col items-center gap-3 text-muted-foreground animate-pulse">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <span className="font-medium text-sm">AI Generating...</span>
          </div>
        ) : isFailed ? (
          <div className="flex flex-col items-center gap-2 text-destructive">
            <AlertCircle className="h-10 w-10" />
            <span className="font-medium text-sm">Generation Failed</span>
          </div>
        ) : (
          <div className="relative w-full h-full">
            {proposal.resultImageUrl ? (
              <img 
                src={proposal.resultImageUrl} 
                alt={proposal.title} 
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                No Preview Available
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          </div>
        )}
        
        <Badge 
          className={`absolute top-3 right-3 capitalize shadow-sm ${
            isPending ? 'bg-yellow-500/80 hover:bg-yellow-500/80' : 
            isFailed ? 'bg-destructive/80 hover:bg-destructive/80' : 
            'bg-primary/90 hover:bg-primary/90'
          }`}
        >
          {proposal.type}
        </Badge>
      </div>

      <CardHeader className="p-4 pb-2">
        <h3 className="font-display font-bold text-lg leading-tight line-clamp-1">{proposal.title}</h3>
        <p className="text-xs text-muted-foreground">
          {proposal.createdAt ? formatDistanceToNow(new Date(proposal.createdAt), { addSuffix: true }) : 'Just now'}
        </p>
      </CardHeader>

      <CardContent className="p-4 pt-0">
        <p className="text-sm text-muted-foreground line-clamp-2 min-h-[2.5em]">
          {proposal.description || "AI generated layout proposal based on your room configuration."}
        </p>
      </CardContent>

      <CardFooter className="p-4 pt-0 flex gap-2">
        <Link href={`/proposals/${proposal.id}`} className="flex-1">
            <Button 
                variant={isPending ? "outline" : "default"} 
                className="w-full"
                disabled={isPending || isFailed}
                data-testid={`button-view-proposal-${proposal.id}`}
            >
                {isPending ? "Processing..." : "View Proposal"}
                {!isPending && !isFailed && <ArrowRight className="ml-2 h-4 w-4" />}
            </Button>
        </Link>
        <Button 
          variant="outline" 
          size="icon"
          onClick={handleDelete}
          disabled={isDeleting}
          data-testid={`button-delete-proposal-${proposal.id}`}
        >
          {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
        </Button>
      </CardFooter>
    </Card>
  );
}
