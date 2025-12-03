# Video Sharing Platform Design Guidelines

## Design Approach
**Reference-Based Approach**: Drawing inspiration from YouTube's content organization and Clario's dark interface aesthetic, creating a modern video-sharing platform optimized for content discovery and engagement.

## Core Design Principles
- **Content-First**: Video thumbnails and content take visual priority
- **Dark Theme Sophistication**: Professional dark interface reducing eye strain during extended viewing
- **Clear Information Hierarchy**: Distinguishing between regular videos, shorts, and other content types
- **Engagement-Focused**: Prominent display of metrics (views, likes, comments) to drive interaction

## Typography
- **Primary Font**: Inter or similar modern sans-serif via Google Fonts
- **Headings**: Font weight 600-700, sizes: Page titles (text-2xl), Section headers (text-xl), Video titles (text-base to text-lg)
- **Body Text**: Font weight 400, size text-sm for metadata, text-base for descriptions
- **Metrics**: Font weight 500, smaller sizes (text-xs to text-sm) for view counts, likes

## Layout System
- **Spacing Units**: Tailwind units of 2, 4, 6, and 8 for consistent rhythm (p-4, gap-6, my-8)
- **Container**: max-w-7xl for main content areas
- **Grid Layouts**: 
  - Video grid: grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4
  - Shorts grid: Tighter spacing with grid-cols-2 md:grid-cols-4 lg:grid-cols-6
- **Sidebar**: Fixed width (w-64) collapsible on mobile

## Color Palette
Dark theme foundation with blue accent system:
- **Primary Accent**: Blue (#3B82F6 range) for CTAs, active states, links
- **Background Layers**: Deep dark base with slightly lighter cards for depth
- **Text Hierarchy**: White/near-white for primary text, gray variants for secondary
- **Interactive States**: Blue highlights for hover/active on dark backgrounds

## Component Library

### Navigation
- **Top Bar**: Fixed header with logo, search bar (prominent center position), create button, user avatar
- **Sidebar**: Fixed left navigation with icons + labels, active state with blue accent background, sections for Home, Shorts, Channels, Discussions
- **Category Pills**: Horizontal scrollable list beneath header, rounded-full badges with active state highlighting

### Video Cards
- **Thumbnail Container**: 16:9 aspect ratio, rounded corners (rounded-lg), duration badge overlay (bottom-right)
- **Metadata Layout**: Creator avatar (circular, w-10 h-10), video title (2 lines with ellipsis), channel name, view count • upload time
- **Hover State**: Slight scale transform, shadow increase

### Shorts Cards
- **Vertical Format**: 9:16 aspect ratio thumbnails, more compact than regular videos
- **Minimal Metadata**: Title overlay on thumbnail, view count badge

### User Profile
- **Header Section**: Large avatar (w-24 h-24), name/username display, bio text area
- **Stats Row**: Grid display showing video count, channel count, discussion count with labeled numbers
- **Edit Profile**: Form fields for first name, last name, bio, avatar upload with preview

### Video Player Page
- **Player Area**: Full-width video player (max-w-5xl centered), responsive 16:9 ratio
- **Action Bar**: Like button, view count, share button, horizontal layout below player
- **Comments Section**: Threaded layout with user avatars, timestamp, like counts per comment

### Content Filters
- **Type Tabs**: All, Videos, Shorts, Channels, Discussions - horizontal tabs with underline active state
- **Category Filters**: Multi-select pills (Mathematics, Business, Science, Art & Design, Music, Health, Fitness, Programming, English)

### Forms & Modals
- **Upload Modal**: Large area for video file drop/select, fields for title, description, category dropdown
- **Login/Register**: Centered cards with input fields, social login buttons (Google, GitHub), blue CTA buttons

## Interaction Patterns
- **Infinite Scroll**: Content loads as user scrolls down feed
- **Search**: Real-time suggestions dropdown, separate results page with filters
- **Video Playback**: Click thumbnail to navigate to player page, autoplay shorts in feed
- **Engagement**: One-click like/unlike, comment field always visible

## Images
- **User Avatars**: Circular profile images throughout, placeholder for users without uploads
- **Video Thumbnails**: Auto-generated or user-uploaded, always 16:9 for regular videos, 9:16 for shorts
- **Channel Banners**: Optional wide format images on channel pages
- **No Hero Images**: This is a content platform - feeds start immediately

## Accessibility
- All interactive elements have sufficient touch targets (min 44x44px)
- Form inputs have visible labels and error states
- Video thumbnails include duration and view count overlays
- Keyboard navigation fully supported for video browsing

## Responsive Behavior
- **Mobile**: Single column video grid, collapsible sidebar to hamburger menu, search icon that expands
- **Tablet**: 2-3 column grids, persistent sidebar
- **Desktop**: Full 4-column grid, all navigation visible, optimized for mouse interaction