# Product Requirements Document (PRD)
## Project: WhatsApp Order Book
### AI-Powered WhatsApp Order Management System

**Version:** 1.0  
**Product Type:** AI-Powered SaaS Web Application  
**Architecture:** Multi-Agent AI System  
**Frontend:** Next.js, TypeScript, Tailwind CSS  
**Backend:** FastAPI, Python  
**AI Framework:** LangGraph, LangChain  
**LLM Providers:** OpenRouter (primary), Groq (fallback)  
**AI Observability:** Langfuse  
**Database:** PostgreSQL  
**Deployment:** Railway

---

# 1. Product Overview

WhatsApp Order Book is an AI-powered web application designed to help small businesses manage customer orders and payments received through WhatsApp.

The application converts messy WhatsApp chat exports written in Roman Urdu, Urdu, and English into organized order records.

Instead of manually reading hundreds of WhatsApp messages, business owners can upload a chat export and let AI identify customers, products, quantities, prices, order details, and payment information.

Users can review the extracted information, correct mistakes, and save confirmed orders into a centralized database.

The application also includes an AI Business Assistant that answers questions about orders and payments, such as:

- Who has not paid?
- Which customers have pending balances?
- How much money is still outstanding?
- What are this month's gross sales and net sales?

# 2. Problem Statement

Small businesses frequently manage their orders through WhatsApp conversations.

However, important business information is scattered across different messages.

Common problems include:

1. Orders are difficult to track in long conversations.
2. Customer details are not stored in one place.
3. Payment information is mixed with normal chat messages.
4. Business owners forget which customers have paid.
5. Calculating pending payments manually takes time.
6. Finding old order details is difficult.
7. There is no organized reporting system.

WhatsApp Order Book solves these problems by transforming unstructured conversations into structured and searchable business records.

# 3. Product Vision

To provide small businesses with an intelligent order management assistant that converts everyday WhatsApp conversations into organized business data and simplifies order and payment tracking.

# 4. Target Audience

### Primary Users

**1. Small Business Owners**
- Home-based businesses
- Online clothing stores
- Cosmetics sellers
- Food businesses
- Gift and customized product sellers

**2. WhatsApp-Based Sellers**
- Sellers receiving orders through personal WhatsApp accounts
- Businesses managing multiple customers through chat
- Small vendors without dedicated order management software

**3. Business Administrators**
- People responsible for managing orders
- People tracking customer payments
- People maintaining sales records

# 5. Product Goals

The product should:

1. Reduce manual order entry.
2. Convert WhatsApp conversations into organized order records.
3. Identify customer payment statuses.
4. Reduce payment tracking mistakes.
5. Provide quick access to customer order histories.
6. Generate useful business insights.
7. Allow users to interact with their business data through natural language.

# 6. User Roles

### 6.1 Business Owner
The main application user.

Permissions:
- Register and log in.
- Upload WhatsApp chat exports.
- View extracted orders.
- Edit and approve orders.
- Manage customers.
- Track payments.
- View analytics.
- Ask questions through the AI assistant.

### 6.2 Administrator
Responsible for managing application-level operations.

Permissions:
- Manage users.
- Monitor system health.
- Manage application settings.
- Monitor AI processing failures.

Administrator access must be separated from ordinary business-owner access.

# 7. Core Product Features

## 7.1 User Authentication

Users should be able to create accounts and securely access their dashboards.

Features:
- User registration
- Login
- Logout
- Password management
- Protected dashboard routes

## 7.2 WhatsApp Chat Upload

Users can upload exported WhatsApp chat files.

Supported initial format:
- TXT

Features:
- File upload interface
- File validation
- File size validation
- Maximum upload size: 10 MB per TXT file (configurable)
- Upload progress
- Live processing status
- Error handling

The application should display the uploaded file name and processing status.
Uploaded TXT files and normalized messages are retained for six months; users can request earlier deletion.
Processing progress must update live without a page refresh. Each user may create or join multiple businesses and select an active business; all displayed data and assistant answers are scoped to that selection.
If the same file was already imported for that business, show the existing import and let the user retry it rather than creating a duplicate import.

## 7.3 AI Chat Understanding

The application should understand messages written in:

- Roman Urdu
- Urdu
- English
- Mixed Roman Urdu and English

Example conversation:

Customer: Aapi 2 zinger aur 1 fries book krdo.

Seller: Total 1200 hoga.

Customer: Okay 500 advance bhej diye hain JazzCash se.

Seller: Remaining delivery pe de dena.

The AI should extract:

- Customer: Customer name if available
- Product: Zinger and Fries
- Quantity: 2 and 1
- Total Amount: Rs. 1,200
- Paid Amount: Rs. 500
- Remaining Amount: Rs. 700
- Payment Method: JazzCash
- Payment Status: Partially Paid

The system must not invent missing customer names, prices, or payment information.

## 7.4 AI Order Extraction

The system should identify order-related messages and convert them into structured order records.

Extracted fields:

- Customer Name
- Customer Phone Number (if available)
- Order Date
- Product Name
- Quantity
- Unit Price (if available)
- Total Amount
- Delivery Address (if available)
- Order Notes
- Order Status

The system should identify multiple orders from the same customer when the conversation supports them.

## 7.5 Payment Tracking

The system should identify payment-related messages and organize payment information.

Features:
- Extract payment amounts.
- Identify payment methods.
- Associate payments with orders when possible.
- Calculate total paid amount.
- Calculate remaining balance.
- Display payment history.
- Require explicit user approval before an AI-extracted payment becomes confirmed.

Payment statuses:

1. Unpaid – No confirmed payment has been received.
2. Partially Paid – Some payment has been received.
3. Paid – The full order amount has been received.

The backend must calculate payment balances using stored numeric values.
Refunds must be separate reversal entries linked to the original payment. Refunds against allocated payments also reverse the corresponding order allocation. Cancelled orders are excluded from sales totals. Overpayments appear as customer credit until explicitly allocated; order balances must not become negative.
Show gross sales and net sales separately: gross sales sum approved non-cancelled order totals; net sales subtract confirmed refunds against order allocations. Refunds from unallocated customer credit reduce net payments received, not sales. Correcting a confirmed receipt requires a linked reversal and replacement entry rather than editing or deleting the original.

## 7.6 Human-in-the-Loop Review

AI-generated records must be reviewed before being finalized.

Users should be able to:

- View extracted order information.
- Edit customer information.
- Correct product names and quantities.
- Update order amounts.
- Correct payment information.
- Approve valid orders.
- Approve each extracted payment before it is recorded as confirmed.
- Reject incorrect records.

Missing or uncertain fields should be highlighted.

## 7.7 Order Management Dashboard

The dashboard should display all confirmed orders.

Features:
- Orders table
- Customer information
- Order amount
- Paid amount
- Remaining balance
- Payment status
- Order status
- Search and filters
- Order details view
- Edit and reversible archive actions

Users should be able to filter orders by payment status.

## 7.8 Customer Management

The application should maintain a customer directory. One user may manage multiple businesses, with business records isolated from each other. Customer phone numbers are optional and stored when available.

Features:
- Customer name
- Phone number
- Total orders
- Total spending
- Total paid
- Outstanding balance
- Customer order history

The system should identify existing customers without automatically merging records when identity is uncertain.

## 7.9 AI Business Assistant

The application should include a conversational assistant for querying business information.

Example questions:

**Payment Questions**
- Who has not paid?
- Show customers who partially paid.
- How much payment is pending?
- Who has completed their payments?

**Order Questions**
- Show all orders from today.
- Find orders for a particular customer.
- How many orders were received this month?
- Show the latest five orders.

**Business Analytics**
- What are my gross sales and net sales?
- How much money have I received?
- Which customer has the highest spending?
- What is my monthly gross sales, refunds, and net sales summary?

The assistant should use database-backed tools to retrieve factual information.

It should not invent financial figures or customer information.

## 7.10 Analytics Dashboard

The dashboard should display:

### Key Performance Indicators
- Total Orders
- Gross Sales
- Approved Refunds
- Net Sales (gross sales less approved refunds)
- Net Amount Received (confirmed receipts less confirmed refunds)
- Pending Payments
- Unallocated Customer Credit

### Charts
- Monthly Gross Sales, Refunds, and Net Sales Chart
- Order Status Distribution
- Payment Status Distribution
- Recent Orders

All analytics must be calculated using database records.

# 8. User Stories

| ID | User Story | Priority |
|---|---|---|
| US-01 | As a user, I want to register and log in so that my business data remains private. | High |
| US-02 | As a user, I want to upload WhatsApp chat exports so that I do not need to enter orders manually. | High |
| US-03 | As a user, I want AI to understand Roman Urdu conversations so that my chats can be processed automatically. | High |
| US-04 | As a user, I want orders extracted into structured records. | High |
| US-05 | As a user, I want payment amounts extracted so that I can track customer balances. | High |
| US-06 | As a user, I want to review and correct extracted orders before saving them. | High |
| US-07 | As a user, I want to view all orders in a table. | High |
| US-08 | As a user, I want to identify unpaid customers quickly. | High |
| US-09 | As a user, I want to search and filter customer orders. | Medium |
| US-10 | As a user, I want an AI assistant to answer questions about my business. | High |
| US-11 | As a user, I want to see sales and payment analytics. | Medium |
| US-12 | As a user, I want to view individual customer order histories. | Medium |

# 9. Main User Journey

### Journey 1: Upload and Process WhatsApp Chat

1. User opens the application.
2. User logs in.
3. User navigates to the Upload Chat page.
4. User selects a WhatsApp TXT export.
5. User uploads the file.
6. Backend validates the file.
7. LangGraph AI workflow starts processing.
8. AI extracts customer, order, and payment information.
9. Validation Agent checks extracted records.
10. User views extracted orders.
11. User edits incorrect information.
12. User approves the records.
13. Confirmed orders are saved in PostgreSQL.
14. Dashboard updates automatically.

### Journey 2: Find Unpaid Customers

1. User opens the AI Assistant.
2. User asks: "Who has not paid?"
3. AI interprets the question.
4. LangGraph routes the request to the Reporting Agent.
5. Reporting Agent queries the database.
6. Backend retrieves unpaid orders and customer information.
7. AI formats the results.
8. User receives a list of unpaid customers and pending amounts.

### Journey 3: Manage an Order

1. User opens the Orders page.
2. User searches for a customer.
3. User opens an order.
4. User views products and payment details.
5. User updates the information if necessary.
6. User saves the changes.
7. Database records are updated.

# 10. Product Pages and Navigation

The application should contain the following pages:

| Page | Purpose |
|---|---|
| Landing Page | Introduce the application |
| Register | Create a new account |
| Login | Authenticate users |
| Dashboard | Display business overview |
| Upload Chat | Upload WhatsApp exports |
| Processing | Show AI processing progress |
| Review Orders | Review extracted information |
| Orders | Manage all confirmed orders |
| Customers | Manage customer records |
| Payments | Track customer payments |
| AI Assistant | Ask business questions |
| Analytics | View business insights |
| Settings | Manage account preferences |

# 11. MVP Scope and Priorities

The project will be developed in phases.

### Phase 1 – Core Foundation
- Authentication
- Dashboard layout
- Database setup
- WhatsApp TXT upload

### Phase 2 – AI Processing
- Chat Parser Agent
- Order Extraction Agent
- Payment Agent
- Validation Agent
- LangGraph workflow
- OpenRouter primary and Groq fallback integration
- Live processing updates using Server-Sent Events (SSE)
- Six-month source chat retention and earlier user-requested deletion
- Multiple businesses per user
- Langfuse tracing

### Phase 3 – Order Management
- Human review interface
- Order confirmation
- Orders table
- Customer management
- Payment tracking

### Phase 4 – AI Assistant and Analytics
- Reporting Agent
- Database query tools
- AI business assistant
- Sales analytics
- Payment summaries

### Phase 5 – Deployment
- Railway frontend deployment
- Railway backend deployment
- Railway PostgreSQL setup
- Production configuration
- Testing and monitoring

# 12. Out of Scope for MVP

The following features will not be included in the first version:

- Direct WhatsApp Business API integration
- Automatic WhatsApp message synchronization
- Voice message processing
- Payment gateway integration
- Automatic payment verification
- Receipt OCR
- Inventory management
- Automated WhatsApp reminders
- Advanced sales forecasting
- Advanced multi-business staff permissions

These features can be considered for future releases.

# 13. Product Success Metrics

The following metrics will help evaluate product performance:

1. Percentage of correctly extracted orders.
2. Percentage of correctly identified payments.
3. Time required to process a chat export.
4. Number of orders successfully confirmed.
5. Accuracy of unpaid customer identification.
6. Number of users successfully completing the upload workflow.
7. Number of AI assistant queries answered correctly.

Initial measurable targets:

- At least 90% correct extraction on a curated test dataset.
- 100% correct payment balance calculations for validated records.
- 100% of finalized AI-generated orders require user approval in the MVP.
- 100% of AI-extracted payments require explicit user approval before confirmation.

# 14. Edge Cases and Business Rules

The application must handle:

- Missing customer names.
- Multiple customers with similar names.
- Different spellings of Roman Urdu words.
- Multiple orders in one conversation.
- Order cancellations.
- Updated product quantities.
- Changed order prices.
- Advance payments.
- Multiple payments for one order.
- Duplicate payment messages.
- Payments that cannot be associated with an order.
- Conflicting order information.
- Missing delivery information.

The system must preserve uncertainty rather than automatically inventing missing information.

MVP business rules:
- Product catalog is optional; users may enter free-text order item names.
- Orders, customers, and products are archived reversibly by default.
- Cancelled orders are excluded from sales totals.
- Refunds are recorded as separate reversals linked to original payments; original receipts remain visible.
- Overpayments are shown as unallocated customer credit until explicitly applied to an order.
- Users may manage multiple businesses; all lists, reports, and assistant queries use the selected business.

# 15. Product Acceptance Criteria

The MVP is accepted when:

1. Users can securely register and log in.
2. Users can upload valid WhatsApp TXT files.
3. The AI can process Roman Urdu and mixed-language conversations.
4. The system extracts structured customer and order information.
5. The system identifies payment information.
6. Users can review and approve extracted orders.
7. Confirmed orders are saved in the database.
8. Users can view and filter orders.
9. Users can identify unpaid and partially paid customers.
10. The AI assistant can answer business questions using real database records.
11. Dashboard analytics reflect stored business data.
12. The application is deployed successfully on Railway.

# 16. Final Product Direction

WhatsApp Order Book will be developed as an AI-powered order management SaaS application.

The product will combine conversational AI, structured data extraction, human-in-the-loop validation, payment tracking, and business analytics.

The primary focus of the MVP is to solve one major business problem:

**Turning messy WhatsApp conversations into organized orders and making it easy to identify who has not paid.**
