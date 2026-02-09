import { useRooms } from "@/hooks/use-rooms";
import { CreateRoomDialog } from "@/components/CreateRoomDialog";
import { RoomCard } from "@/components/RoomCard";
import { Loader2, LayoutTemplate } from "lucide-react";
import { motion } from "framer-motion";
import spatiaLogo from "@assets/eddcf7cd-8db3-4518-8f18-245dbc098380i_1770000032498.png";

export default function Home() {
  const { data: rooms, isLoading, error } = useRooms();

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <div className="relative bg-primary/5 border-b border-border/50 py-16 sm:py-24 overflow-hidden">
        <div className="absolute top-0 right-0 -mr-24 -mt-24 w-96 h-96 bg-accent/10 rounded-full blur-3xl"></div>
        <div className="absolute bottom-0 left-0 -ml-24 -mb-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl"></div>
        
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-3xl">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <div className="mb-6">
                <img src={spatiaLogo} alt="Spatia" className="h-40 sm:h-56 lg:h-64" />
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display font-bold text-foreground mb-6 leading-tight">
                Reimagine Your Space <br/>
                <span className="text-primary bg-clip-text">with Spatia</span>
              </h1>
              <p className="text-lg sm:text-xl text-muted-foreground mb-8 max-w-2xl leading-relaxed">
                Upload a photo of your room and let our AI suggest stunning new layouts, furniture arrangements, and interior styles instantly.
              </p>
              
              <div className="flex flex-wrap gap-4">
                <CreateRoomDialog />
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-2xl font-bold font-display flex items-center gap-2">
            <LayoutTemplate className="w-6 h-6 text-primary" />
            Your Rooms
          </h2>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-6 text-center text-destructive">
            <p className="font-medium">Failed to load rooms</p>
            <p className="text-sm mt-1 opacity-80">{error.message}</p>
          </div>
        ) : rooms?.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed border-border/60"
          >
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <LayoutTemplate className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-bold mb-2">No rooms yet</h3>
            <p className="text-muted-foreground max-w-md mx-auto mb-6">
              Get started by uploading your first room photo. We'll analyze it and help you redesign.
            </p>
            <CreateRoomDialog />
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 lg:gap-8">
            {rooms?.map((room, index) => (
              <motion.div
                key={room.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
              >
                <RoomCard room={room} />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
