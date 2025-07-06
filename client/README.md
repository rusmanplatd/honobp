# HonoBP Dashboard Client

A modern, responsive dashboard client built with Next.js 15, React 19, and TypeScript for managing your HonoBP application.

## Features

- 🔐 **Authentication System** - Secure login with JWT tokens
- 📊 **Real-time Dashboard** - Live system metrics and health monitoring
- 👥 **User Management** - CRUD operations for user accounts
- 🛠️ **Service Management** - Monitor and manage your services
- 📱 **Responsive Design** - Works on desktop, tablet, and mobile
- 🎨 **Modern UI** - Built with shadcn/ui components and Tailwind CSS
- 🔄 **Real-time Updates** - Auto-refreshing data with configurable intervals
- 🌙 **Dark Mode Ready** - Prepared for dark mode support
- 📈 **System Monitoring** - Real-time system health and performance metrics

## Tech Stack

- **Framework**: Next.js 15 with App Router
- **UI Library**: React 19
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **UI Components**: shadcn/ui (Radix UI primitives)
- **Forms**: React Hook Form with Zod validation
- **Icons**: Lucide React
- **Date Handling**: date-fns
- **Charts**: Recharts
- **Notifications**: Sonner

## Getting Started

### Prerequisites

- Node.js 18+ or Bun
- A running HonoBP backend server

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd honobp/client
   ```

2. **Install dependencies**
   ```bash
   npm install
   # or
   bun install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.local.example .env.local
   ```
   
   Edit `.env.local` with your configuration:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:3000/api
   NEXT_PUBLIC_APP_NAME=HonoBP Dashboard
   NEXT_PUBLIC_APP_VERSION=1.0.0
   ```

4. **Start the development server**
   ```bash
   npm run dev
   # or
   bun dev
   ```

5. **Open your browser**
   Navigate to [http://localhost:4000](http://localhost:4000)

## Project Structure

```
client/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── dashboard/          # Dashboard pages
│   │   ├── login/              # Authentication pages
│   │   ├── layout.tsx          # Root layout
│   │   └── page.tsx            # Home page
│   ├── components/             # React components
│   │   ├── Dashboard/          # Dashboard-specific components
│   │   ├── Auth/               # Authentication components
│   │   ├── Layout/             # Layout components
│   │   └── ui/                 # shadcn/ui components
│   ├── contexts/               # React contexts
│   │   └── AuthContext.tsx     # Authentication context
│   ├── hooks/                  # Custom React hooks
│   │   └── useApi.ts           # API data fetching hook
│   ├── lib/                    # Utility libraries
│   │   ├── api.ts              # API client and types
│   │   └── utils.ts            # Utility functions
│   └── styles/                 # Global styles
├── public/                     # Static assets
├── .env.local                  # Environment variables
└── package.json                # Dependencies and scripts
```

## API Integration

The client connects to your HonoBP backend API and provides interfaces for:

- **Authentication**: Login, logout, token refresh
- **User Management**: List, create, update, delete users
- **Service Management**: Monitor and manage services
- **System Health**: Real-time system metrics and health status
- **Notifications**: Real-time notifications and alerts
- **Cache Management**: View and manage cache statistics
- **Job Management**: Monitor background jobs and queues

## Components

### Authentication
- `LoginForm` - Secure login with form validation
- `AuthContext` - Global authentication state management

### Dashboard
- `DashboardOverview` - Main dashboard with metrics and system health
- `UsersTable` - User management with CRUD operations
- `ServicesTable` - Service monitoring and management
- `DashboardLayout` - Responsive layout with navigation

### UI Components
Built with shadcn/ui for consistency and accessibility:
- Cards, Tables, Forms, Buttons
- Dialogs, Dropdowns, Badges
- Loading states and error handling

## Features in Detail

### Real-time Data
- Auto-refreshing dashboard metrics (30-second intervals)
- Live system health monitoring
- Real-time user and service data updates

### Responsive Design
- Mobile-first design approach
- Adaptive navigation (sidebar on desktop, drawer on mobile)
- Optimized for all screen sizes

### Error Handling
- Comprehensive error boundaries
- User-friendly error messages
- Automatic retry mechanisms

### Performance
- Optimized API calls with caching
- Lazy loading of components
- Efficient re-rendering with React 19

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NEXT_PUBLIC_API_URL` | Backend API URL | `http://localhost:3000/api` |
| `NEXT_PUBLIC_APP_NAME` | Application name | `HonoBP Dashboard` |
| `NEXT_PUBLIC_APP_VERSION` | Application version | `1.0.0` |

## Authentication Flow

1. User enters credentials on login page
2. Client sends request to `/api/auth/login`
3. Backend validates and returns JWT tokens
4. Client stores tokens and redirects to dashboard
5. Protected routes check authentication status
6. Automatic token refresh when needed

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Support

For support and questions:
- Check the documentation
- Open an issue on GitHub
- Contact the development team
