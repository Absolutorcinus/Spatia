import { db } from "./db";
import {
  rooms,
  items,
  layoutProposals,
  products,
  type InsertRoom,
  type InsertItem,
  type InsertLayoutProposal,
  type InsertProduct,
  type Room,
  type Item,
  type LayoutProposal,
  type Product,
} from "@shared/schema";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  // Room operations
  createRoom(room: InsertRoom): Promise<Room>;
  getRoom(id: number): Promise<Room | undefined>;
  getRooms(): Promise<Room[]>;
  deleteRoom(id: number): Promise<boolean>;

  // Item operations
  createItem(item: InsertItem): Promise<Item>;
  getItemsByRoomId(roomId: number): Promise<Item[]>;
  getItem(id: number): Promise<Item | undefined>;

  // Proposal operations
  createProposal(proposal: InsertLayoutProposal): Promise<LayoutProposal>;
  getProposal(id: number): Promise<LayoutProposal | undefined>;
  getProposalsByRoomId(roomId: number): Promise<LayoutProposal[]>;
  updateProposalStatus(id: number, status: string, result?: Partial<LayoutProposal>): Promise<LayoutProposal>;
  updateProposalBudget(id: number, budget: number): Promise<LayoutProposal>;
  deleteProposal(id: number): Promise<boolean>;

  // Product operations
  createProduct(product: InsertProduct): Promise<Product>;
  getProductsByProposalId(proposalId: number): Promise<Product[]>;
  deleteProductsByProposalId(proposalId: number): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  // Room operations
  async createRoom(room: InsertRoom): Promise<Room> {
    const [newRoom] = await db.insert(rooms).values(room).returning();
    return newRoom;
  }

  async getRoom(id: number): Promise<Room | undefined> {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, id));
    return room;
  }

  async getRooms(): Promise<Room[]> {
    return await db.select().from(rooms).orderBy(desc(rooms.createdAt));
  }

  async deleteRoom(id: number): Promise<boolean> {
    // First get all proposals for this room
    const roomProposals = await db.select().from(layoutProposals).where(eq(layoutProposals.roomId, id));
    
    // Delete products for each proposal (to avoid foreign key constraint)
    for (const proposal of roomProposals) {
      await db.delete(products).where(eq(products.proposalId, proposal.id));
    }
    
    // Now delete items and proposals
    await db.delete(items).where(eq(items.roomId, id));
    await db.delete(layoutProposals).where(eq(layoutProposals.roomId, id));
    await db.delete(rooms).where(eq(rooms.id, id));
    return true;
  }

  // Item operations
  async createItem(item: InsertItem): Promise<Item> {
    const [newItem] = await db.insert(items).values(item).returning();
    return newItem;
  }

  async getItemsByRoomId(roomId: number): Promise<Item[]> {
    return await db.select().from(items).where(eq(items.roomId, roomId));
  }

  async getItem(id: number): Promise<Item | undefined> {
    const [item] = await db.select().from(items).where(eq(items.id, id));
    return item;
  }

  // Proposal operations
  async createProposal(proposal: InsertLayoutProposal): Promise<LayoutProposal> {
    const [newProposal] = await db.insert(layoutProposals).values(proposal).returning();
    return newProposal;
  }

  async getProposal(id: number): Promise<LayoutProposal | undefined> {
    const [proposal] = await db.select().from(layoutProposals).where(eq(layoutProposals.id, id));
    return proposal;
  }

  async getProposalsByRoomId(roomId: number): Promise<LayoutProposal[]> {
    return await db.select().from(layoutProposals).where(eq(layoutProposals.roomId, roomId)).orderBy(desc(layoutProposals.createdAt));
  }

  async updateProposalStatus(id: number, status: string, result?: Partial<LayoutProposal>): Promise<LayoutProposal> {
    const [updated] = await db
      .update(layoutProposals)
      .set({ status, ...result })
      .where(eq(layoutProposals.id, id))
      .returning();
    return updated;
  }

  async deleteProposal(id: number): Promise<boolean> {
    // Delete associated products first
    await db.delete(products).where(eq(products.proposalId, id));
    await db.delete(layoutProposals).where(eq(layoutProposals.id, id));
    return true;
  }

  async updateProposalBudget(id: number, budget: number): Promise<LayoutProposal> {
    const [updated] = await db
      .update(layoutProposals)
      .set({ budget })
      .where(eq(layoutProposals.id, id))
      .returning();
    return updated;
  }

  // Product operations
  async createProduct(product: InsertProduct): Promise<Product> {
    const [newProduct] = await db.insert(products).values(product).returning();
    return newProduct;
  }

  async getProductsByProposalId(proposalId: number): Promise<Product[]> {
    return await db.select().from(products).where(eq(products.proposalId, proposalId)).orderBy(desc(products.createdAt));
  }

  async deleteProductsByProposalId(proposalId: number): Promise<boolean> {
    await db.delete(products).where(eq(products.proposalId, proposalId));
    return true;
  }
}

export const storage = new DatabaseStorage();
