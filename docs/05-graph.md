# 05 — Data graph

Stage 1 models (person reports). Stage 2 models (Asset Pulse) are listed below and joined to `Ticket`.

```mermaid
erDiagram
  Site ||--o{ Technician : "home site"
  Site ||--o{ Ticket : has
  Technician ||--o{ Ticket : assigned
  Ticket ||--o{ TicketPart : predicts
  Part ||--o{ TicketPart : matched
  Ticket ||--o{ Reservation : holds
  Part ||--o{ Reservation : reserved
  Ticket ||--o{ PurchaseRequest : drafts
  PurchaseRequest ||--o{ PurchaseRequestLine : lines
  Part |o--o{ PurchaseRequestLine : "for part"
  Ticket ||--o{ DispatchMessage : sends
  Ticket ||--o{ TicketEvent : trace

  Site { string id PK  string code UK  string nameEn  string nameAr  string city  string[] areas  bool serverRoom }
  Technician { string id PK  string name  string trade  string phone  string siteId FK  bool available }
  Part { string id PK  string sku UK  string nameEn  string nameAr  string category  string[] keywords  int onShelf  string location }
  Ticket { string id PK  string code UK  string source  string priority  string category  string status  datetime slaDueAt  datetime respondedAt  float confidence  bool needsReview  string trackingToken UK }
  TicketPart { string id PK  string ticketId FK  string partId FK  string search  int qty  int reserved  string status }
  Reservation { string id PK  string ticketId FK  string partId FK  int qty  datetime expiresAt  string state }
  PurchaseRequest { string id PK  string code UK  string ticketId FK  string status  string approvedBy }
  PurchaseRequestLine { string id PK  string requestId FK  string partId FK  string description  int qty }
  DispatchMessage { string id PK  string ticketId FK  string channel  string recipient  string body }
  TicketEvent { string id PK  string ticketId FK  string type  string actor  json data }
  Setting { string key PK  json value }
```

## Stage 2 (Asset Pulse)

```mermaid
erDiagram
  Site ||--o{ Asset : has
  AssetType ||--o{ Asset : typed
  AssetType ||--o{ Signal : defines
  Asset ||--o{ Sensor : carries
  Signal ||--o{ Sensor : measures
  Sensor ||--o{ Reading : raw
  Sensor ||--o{ ReadingAgg5m : summary
  Asset ||--o{ Alert : raises
  Alert ||--o{ AlertEvent : trace
  Alert ||--o{ Finding : evidence
  Alert |o--o| Ticket : "work order"
  Ticket ||--o{ Feedback : outcome
  Asset ||--o{ DemoFault : simulated
```
