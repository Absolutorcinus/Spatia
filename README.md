# Spatia - AI Room Design App

An AI-powered room design application that uses Google Gemini to analyze room images, detect furniture, and generate design proposals.

## Features

- **Upload Room Images**: Add room photos via file upload or URL
- **AI Detection**: Automatically detects furniture and items with bounding boxes
- **Design Proposals**: Three types of AI-generated proposals:
  - **Rearrange**: Optimize existing furniture layout
  - **Swap**: Suggest replacement items
  - **Redesign**: Complete room makeover
- **Shopping List**: Product recommendations with:
  - Budget controls
  - IKEA product search
  - Google Shopping price comparison

## Tech Stack

- **Frontend**: React, TypeScript, TanStack Query, Wouter, Tailwind CSS, Shadcn UI
- **Backend**: Express.js, PostgreSQL, Drizzle ORM
- **AI**: Google Gemini API

## Setup

### Prerequisites

- Node.js 18+
- PostgreSQL database
- Google Gemini API key

### Environment Variables

Create a `.env` file with:

```
DATABASE_URL=your_postgresql_connection_string
GEMINI_API_KEY=your_gemini_api_key
SESSION_SECRET=your_session_secret
```

### Installation

```bash
# Install dependencies
npm install

# Push database schema
npm run db:push

# Start development server
npm run dev
```

The app runs on `http://localhost:5000`

## Project Structure

```
client/src/
  ├── pages/
  │   ├── Home.tsx          # Room listing
  │   ├── RoomDetails.tsx   # Room view with proposals
  │   └── ProposalDetails.tsx # Proposal details
  ├── components/
  │   ├── RoomCard.tsx      # Room display card
  │   ├── ProposalCard.tsx  # Proposal display card
  │   └── ShoppingList.tsx  # Product recommendations
  └── lib/                  # Utilities

server/
  ├── routes.ts             # API endpoints
  ├── storage.ts            # Database operations
  ├── db.ts                 # Database connection
  └── prompt_config.yaml    # AI prompt templates

shared/
  ├── schema.ts             # Database models & types
  └── routes.ts             # API contract definitions
```

## API Endpoints

- `GET /api/rooms` - List all rooms
- `POST /api/rooms` - Create a room
- `GET /api/rooms/:id` - Get room details
- `DELETE /api/rooms/:id` - Delete a room
- `POST /api/rooms/:roomId/proposals` - Generate proposal
- `GET /api/proposals/:id` - Get proposal
- `DELETE /api/proposals/:id` - Delete proposal
- `PATCH /api/proposals/:id/budget` - Update budget
- `POST /api/proposals/:id/search-products` - Search products
- `GET /api/products/search/ikea` - IKEA product search
- `GET /api/products/search/google` - Google Shopping search

## License

MIT
