# UI/UX Design Brief
## Project: WhatsApp Order Book
### AI-Powered WhatsApp Order Management System

**Version:** 1.0

**Product Type:** SaaS Web Application

**Design Direction:** Modern, Minimal, Professional, AI-Powered Dashboard

**Frontend:** Next.js, TypeScript, Tailwind CSS, shadcn/ui

---

# 1. Project Overview

WhatsApp Order Book is an AI-powered order management application that transforms unstructured WhatsApp chat exports into organized business records.

The UI/UX design must make it easy for business owners to upload conversations, review AI-extracted orders, track payments, manage customers, and interact with an AI Business Assistant.

The interface should be simple enough for non-technical business owners while maintaining a professional SaaS product experience.

# 2. Design Goals

The interface should:

1. Provide a clean and professional dashboard.
2. Make WhatsApp chat uploading simple.
3. Clearly display AI processing progress.
4. Make extracted orders easy to review and correct.
5. Highlight unpaid and partially paid orders.
6. Provide quick access to customer and payment information.
7. Make the AI assistant easy to use.
8. Display useful business analytics.
9. Work smoothly on desktop, tablet, and mobile devices.

# 3. Target Users

The interface is designed for:

- Small business owners.
- Home-based business sellers.
- Online store owners.
- WhatsApp-based vendors.
- Business order administrators.

Users may have limited technical knowledge, so navigation and actions must be straightforward.

# 4. Visual Design System

## 4.1 Design Theme

The application will use a modern light-theme SaaS design.

Design characteristics:

- Minimal interface.
- Clean white backgrounds.
- Soft grey surfaces.
- Rounded cards.
- Subtle borders and shadows.
- Clear typography.
- Consistent spacing.
- Green accent colors for important actions and payment success states.

## 4.2 Color Palette

| Element | Color |
|---|---|
| Primary | #16A34A |
| Primary Dark | #15803D |
| Background | #F8FAFC |
| Surface | #FFFFFF |
| Sidebar | #111827 |
| Main Text | #111827 |
| Secondary Text | #64748B |
| Border | #E2E8F0 |
| Success | #16A34A |
| Warning | #F59E0B |
| Danger | #DC2626 |
| Info | #2563EB |

## 4.3 Typography

Recommended font:

- Inter

Typography hierarchy:

- Page Heading: 24–30px
- Section Heading: 18–22px
- Card Heading: 14–16px
- Body Text: 14–16px
- Small Labels: 12–13px

## 4.4 UI Components

Use shadcn/ui components for:

- Buttons
- Cards
- Tables
- Dialogs
- Dropdown Menus
- Badges
- Tabs
- Input Fields
- Select Menus
- Tooltips
- Sidebars
- Toast Notifications
- Progress Indicators

Use Lucide icons for consistent interface iconography.

# 5. Application Layout

The application will use a dashboard layout with:

1. Left Sidebar
2. Top Navigation Bar
3. Main Content Area
4. Responsive Mobile Navigation

## 5.1 Sidebar Navigation

The sidebar should remain consistent across authenticated application pages.

Navigation structure:

### Main Menu
- Dashboard
- Upload Chat
- Orders
- Customers
- Payments
- AI Assistant
- Analytics

### Management
- Processing History
- Settings

### Bottom Section
- User Profile
- Help & Support
- Logout

The sidebar should support collapsed and expanded states.

# 6. Page-by-Page UI Requirements

## 6.1 Landing Page

Purpose: Introduce the product and encourage users to sign up.

Sections:

- Hero section
- Product introduction
- How it works
- Main features
- Benefits
- Call-to-action
- Footer

Hero heading:

"Turn WhatsApp Chats Into Organized Orders."

Subheading:

"Upload your WhatsApp conversations, let AI organize your orders, and track who has paid and who hasn't."

Primary CTA: Get Started

Secondary CTA: See How It Works

## 6.2 Authentication Pages

### Register Page

Fields:
- Full Name
- Email Address
- Password
- Confirm Password

Button: Create Account

### Login Page

Fields:
- Email Address
- Password

Additional options:
- Remember Me
- Forgot Password
- Login Button

Both pages should use a clean centered authentication card.

## 6.3 Dashboard Page

Purpose: Provide an overview of business performance.

When a user has multiple businesses, show a business switcher in the main navigation and clearly indicate the active business. Switching businesses refreshes all lists, metrics, and assistant context.

### Welcome Section

Display:

"Welcome back!"

Subtitle:

"Here's what's happening with your business today."

Primary action: Upload New Chat

### KPI Cards

Display seven summary cards:

1. Total Orders
2. Gross Sales
3. Approved Refunds
4. Net Sales
5. Net Amount Received
6. Outstanding Balance
7. Unallocated Customer Credit

Each card should include:
- Icon
- Metric title
- Metric value
- Optional comparison with previous period

### Charts

1. Monthly Gross Sales, Refunds, and Net Sales Chart
2. Payment Status Distribution
3. Order Status Overview

### Recent Orders Table

Columns:
- Order ID
- Customer
- Order Date
- Total Amount
- Paid Amount
- Remaining Balance
- Payment Status
- Order Status

### Recent Activity

Display recent actions such as:
- New chat uploaded.
- Orders extracted.
- Orders approved.
- Payment record updated.

## 6.4 Upload Chat Page

Purpose: Allow users to upload WhatsApp exported chat files.

### Page Heading

"Upload WhatsApp Chat"

Subtitle:

"Upload your exported WhatsApp conversation and let AI extract your orders automatically."

### Upload Component

Design a drag-and-drop upload area.

Display:
- Upload icon
- Drag and drop instructions
- Browse Files button
- Supported format: TXT
- Maximum file size: 10 MB per TXT file
- Retention notice: uploaded files and parsed messages are kept for six months; users can request earlier deletion

### Upload Actions

- Select File
- Upload Chat
- Cancel Upload

### File Information

After selecting a file, display:
- File Name
- File Size
- Upload Status
- Upload Progress

### Validation Messages

Show clear messages for:
- Unsupported file type.
- Empty file.
- File too large.
- Invalid chat format.
- Duplicate export already imported; provide a link to the existing import and its retry action.

## 6.5 AI Processing Page

Purpose: Show the progress of the LangGraph workflow.

### Processing Steps

Display a vertical stepper or progress timeline:

1. File Uploaded
2. Chat Parsing
3. Message Understanding
4. Order Extraction
5. Payment Extraction
6. Data Validation
7. Ready for Review

Each step should have:
- Pending status
- In Progress status
- Completed status
- Failed status

Display a summary:

- Total Messages
- Messages Processed
- Orders Detected
- Customers Identified
- Payments Detected

Users should see processing errors and have an option to retry failed jobs.
Processing progress should update live without requiring a page refresh.

## 6.6 Review Orders Page

Purpose: Allow users to verify AI-generated records before saving them.

This is one of the most important screens in the application.

### Page Heading

"Review Extracted Orders"

Subtitle:

"Review and correct the information extracted from your WhatsApp conversation."

### Review Interface

Use a structured table or split-screen layout.

Table columns:

- Select
- Customer
- Products
- Quantity
- Total Amount
- Paid Amount
- Remaining Balance
- Payment Status
- Confidence / Review Flag
- Actions

### Order Detail Panel

When a user selects an order, show:

**Extracted Information**
- Customer details
- Products
- Quantities
- Pricing
- Order date
- Payment details
- Delivery information

**Original Conversation**
Display the relevant original WhatsApp messages that support the extracted information.

This is important because users should be able to verify where the AI obtained the information.

### Actions

- Edit Order
- Approve Order
- Reject Order
- Approve Selected
- Save Changes

Missing or uncertain information should be highlighted.

## 6.7 Orders Page

Purpose: Manage all confirmed orders.

### Page Heading

"Orders"

Primary action: Add Order

### Filters

- All Orders
- Pending
- Processing
- Completed
- Cancelled

Payment filters:

- Paid
- Partially Paid
- Unpaid

### Search

Search by:
- Customer Name
- Order ID
- Product Name
- Phone Number

### Orders Table

Columns:

- Order ID
- Customer Name
- Order Date
- Total Amount
- Paid Amount
- Remaining Balance
- Payment Status
- Order Status
- Actions

Order actions should include reversible archive rather than permanent deletion by default.

### Order Details

Clicking an order should open a detailed view with:
- Customer information
- Order items
- Payment history
- Original extracted messages
- Order notes
- Edit options

## 6.8 Customers Page

Purpose: Maintain a centralized customer directory.

### Customer Table

Columns:
- Customer Name
- Phone Number
- Total Orders
- Total Spending
- Total Paid
- Outstanding Balance
- Actions

### Customer Details Page

Display:
- Customer profile
- Contact information
- Total orders
- Total spending
- Payment summary
- Order history

Users should be able to search and filter customers.

## 6.9 Payments Page

Purpose: Track customer payments.

Show refunds as reversals linked to their original payment. Show overpayment as customer credit, separate from the order amount due.

### Summary Cards

- Net Payments Received (confirmed receipts less confirmed refunds)
- Outstanding Balance
- Unpaid Orders
- Partially Paid Orders

### Payments Table

Columns:
- Payment ID
- Customer
- Order ID (blank when the receipt is not yet allocated)
- Payment Date
- Amount
- Payment Method
- Reference Number
- Entry Type and Record Status (receipt/refund; confirmed/voided)
- Allocated Amount / Unallocated Credit

### Payment Methods

Support:
- Cash
- JazzCash
- Easypaisa
- Bank Transfer
- Other
- Unknown / Not identified

Users should be able to add payments and refunds, and allocate available customer credit. Confirmed financial entries are not edited or deleted in place; corrections use a linked reversal and replacement entry.

## 6.10 AI Assistant Page

Purpose: Allow users to ask questions about their business using natural language.

### Interface Design

Use a modern conversational chat interface inspired by ChatGPT.

Components:
- Chat message area
- User messages
- AI responses
- Message input
- Send button
- New Conversation button
- Conversation History

### Suggested Questions

Display clickable suggested prompts:

- Who has not paid?
- Show partially paid customers.
- How much payment is pending?
- Show today's orders.
- What are my gross sales and net sales this month?
- Which customer has the highest spending?

### AI Response Design

The assistant should return:
- Clear text answers
- Relevant customer information
- Order tables when necessary
- Financial summaries
- References to relevant orders

Example:

User: Who has not paid?

AI:

"Here are the customers with unpaid orders."

Display a table:

Customer | Order ID | Amount Due

The assistant should only use verified database information.

## 6.11 Analytics Page

Purpose: Provide business insights.

### KPI Metrics
- Gross Sales, Approved Refunds, and Net Sales
- Total Orders
- Average Order Value
- Net Payments Received
- Outstanding Balance

### Charts
- Monthly Gross Sales, Refunds, and Net Sales
- Orders Over Time
- Payment Status Distribution
- Top Customers
- Most Ordered Products

### Filters
- Today
- Last 7 Days
- Last 30 Days
- This Month
- Custom Date Range

## 6.12 Processing History Page

Purpose: Show previously uploaded and processed chat files.

Columns:
- File Name
- Upload Date
- Total Messages
- Orders Extracted
- Processing Status
- Actions

Users should be able to view previous processing results, retry failed jobs, and request earlier deletion of an uploaded chat and its parsed messages.

## 6.13 Settings Page

Sections:

### Account Settings
- Full Name
- Email
- Password

### Business Settings
- Business Name
- Business Type
- Currency
- Time Zone

### Preferences
- Theme
- Notification Preferences

# 7. Important UI States

Every page should handle:

1. Loading State
2. Empty State
3. Error State
4. Success State
5. Disabled State
6. Confirmation Dialog

Examples:

Empty Orders:

"No orders found. Upload a WhatsApp chat to get started."

Successful Upload:

"Your chat has been uploaded successfully."

Processing Failure:

"We couldn't process your file. Please try again."

# 8. Responsive Design

The application must support:

### Desktop
- Full sidebar
- Expanded tables
- Multi-column dashboard
- Detailed analytics

### Tablet
- Collapsible sidebar
- Responsive cards
- Scrollable tables

### Mobile
- Mobile navigation
- Stacked KPI cards
- Mobile-friendly order details
- Responsive chat interface
- Touch-friendly buttons

# 9. Accessibility and Usability

- Maintain readable font sizes.
- Use clear labels for form inputs.
- Provide tooltips for unfamiliar actions.
- Use sufficient color contrast.
- Do not rely only on color to communicate payment status.
- Provide confirmation before destructive actions.
- Maintain consistent navigation.

# 10. Frontend Component Architecture

Suggested reusable components:

### Layout Components
- AppSidebar
- TopNavbar
- DashboardLayout
- MobileNavigation

### Dashboard Components
- StatCard
- SalesChart
- PaymentChart
- RecentOrdersTable

### Upload Components
- ChatUploadDropzone
- FilePreview
- UploadProgress

### AI Components
- ProcessingStepper
- AgentStatusCard
- ChatInterface
- ChatMessage
- SuggestedPrompts

### Order Components
- OrdersTable
- OrderDetails
- OrderStatusBadge
- PaymentStatusBadge
- OrderReviewPanel

### Customer and Payment Components
- CustomerTable
- CustomerProfile
- PaymentTable
- PaymentSummary

# 11. Frontend Technical Guidelines

- Use Next.js App Router.
- Use TypeScript for type safety.
- Use Tailwind CSS for styling.
- Use shadcn/ui for reusable UI components.
- Use React Hook Form for complex forms.
- Use Zod for frontend validation.
- Use TanStack Query for server-state management.
- Use Recharts for analytics.
- Keep reusable components separate.
- Use protected routes for authenticated pages.
- Communicate with FastAPI through a centralized API client.

# 12. UX Principles

The following principles should guide all design decisions:

1. Simplicity: Users should understand the interface without technical knowledge.
2. Clarity: Financial information must be easy to understand.
3. Transparency: Users should be able to verify AI-extracted information.
4. Consistency: All pages should follow the same design system.
5. Efficiency: Common actions should require minimum clicks.
6. Responsiveness: The application should work across different screen sizes.
7. Trust: AI-generated financial records must remain reviewable and traceable.

# 13. Final Design Direction

WhatsApp Order Book should look and feel like a modern business SaaS application.

The design should combine the simplicity of a modern admin dashboard with the conversational experience of an AI assistant.

The most important screens are:

1. Dashboard
2. Upload Chat
3. AI Processing
4. Review Orders
5. Orders Management
6. Payments
7. AI Assistant

The UI/UX should prioritize ease of use, accurate financial visibility, and transparent AI-assisted order management.
