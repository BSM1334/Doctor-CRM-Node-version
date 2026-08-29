# Doctor CRM Node

<div align="center">

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Database](https://img.shields.io/badge/Database-MySQL%2FMariaDB-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Templates](https://img.shields.io/badge/Templates-EJS-A91E50)](https://ejs.co/)
[![Localization](https://img.shields.io/badge/Locales-English%20%7C%20Arabic-brightgreen)](locales/)

> A role-based customer relationship management system for managing sales teams and customer pipelines.

[Features](#features) | [Architecture](#architecture) | [Installation](#installation) | [Usage](#usage) | [Security](#security)

</div>

---

## Features

- **Role-based access** for owners, team leaders, and sales representatives
- **Customer pipeline management** across phone call, personal interview, location visit, and contract signed stages
- **Customer ownership** with assignment and reassignment between approved sales users
- **Sales dashboards** with acquisition totals, contracts, in-progress customers, and danger-zone tracking
- **Team management** for creating users, assigning sales representatives, and viewing team performance
- **Owner administration** for approving accounts, managing users, granting permissions, and resetting passwords
- **Search and filtering** for customers, users, pipeline stages, in-progress records, and overdue records
- **Authentication** with Passport local strategy, bcrypt password hashing, and session-based login
- **English and Arabic localization** with RTL support for Arabic views
- **Responsive server-rendered UI** using EJS templates and static CSS/assets
- **WhatsApp links** generated from stored customer and user phone numbers

## Architecture

### System Architecture

```mermaid
graph TB
    Browser["Client Browser"]

    subgraph Server["Express Application"]
        App["app.js"]
        Auth["Passport Authentication"]
        Routes["Route Modules"]
        Views["EJS Views and Layout"]
        I18n["English / Arabic i18n"]
    end

    subgraph Data["Data Layer"]
        Models["MySQL Model Helpers"]
        Database["MySQL or MariaDB"]
    end

    Browser -->|HTTP| App
    App --> Auth
    App --> Routes
    Routes --> Views
    Routes --> Models
    Views --> I18n
    Models --> Database
```

### Application Flow

```mermaid
flowchart TD
    Visit["Visit application"] --> Login{"Authenticated?"}
    Login -->|No| AuthPages["Login or register"]
    AuthPages --> Approval{"Approved?"}
    Approval -->|No| Pending["Wait for owner approval"]
    Approval -->|Yes| Role{"User role"}
    Login -->|Yes| Role
    Role -->|Owner| OwnerDash["Owner dashboard"]
    Role -->|Team leader| LeaderDash["Team leader dashboard"]
    Role -->|Sales| SalesDash["Sales dashboard"]
    OwnerDash --> CustomerOps["Search, assign, update, or delete customers"]
    LeaderDash --> CustomerOps
    SalesDash --> CustomerOps
```

### Roles and Responsibilities

| Role                 | Access and responsibilities                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| Owner                | Organization-wide customer and user visibility, approvals, permissions, team assignments, and dashboards |
| Team leader          | Team dashboard, team sales representatives, team customer records, and sales-user management             |
| Sales representative | Own customer records, pipeline updates, personal dashboard, and profile/password management              |

### Route Groups

| Area            | Base path                | Purpose                                                   |
| --------------- | ------------------------ | --------------------------------------------------------- |
| Authentication  | `/auth`                  | Login, registration, logout, and password changes         |
| Sales dashboard | `/sales-dashboard`       | Sales representative metrics and customer list            |
| Team dashboard  | `/team-leader-dashboard` | Team metrics and team member overview                     |
| Customers       | `/customers`             | Create, view, update, filter, and delete customer records |
| Owner dashboard | `/owner`                 | Organization administration and reporting                 |
| Profile         | `/profile`               | Current user profile                                      |

### Project Structure

```text
Doctor-CRM-Node-version/
├── app.js                  # Express application entry point
├── config/passport.js      # Passport local authentication strategy
├── models/                 # MySQL queries and domain models
├── routes/                 # Authentication, dashboard, customer, and owner routes
├── utils/auth.js           # Authentication and role guards
├── views/                  # EJS pages and shared layout/partials
├── locales/                # English and Arabic translations
├── public/                 # CSS, images, manifest, and service worker
├── crm_db.sql              # MySQL/MariaDB schema and seed data
├── .env.example            # Environment variable template
└── package.json            # Scripts and dependencies
```

## Installation

### Prerequisites

- **Node.js** 18 or newer
- **npm**
- **MySQL 5.7+ or MariaDB 10.4+**
- A browser with JavaScript enabled

### 1. Install dependencies

```bash
npm install
```

### 2. Create and import the database

Create the database, then import the supplied SQL dump:

```bash
mysql -u root -p -e "CREATE DATABASE crm_db CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;"
mysql -u root -p crm_db < crm_db.sql
```

You can also import `crm_db.sql` through phpMyAdmin or another MySQL/MariaDB client. The dump contains the tables used by the application, including the existing Django-compatible `auth_*` and `webapp_*` tables.

### 3. Configure environment variables

Copy `.env.example` to `.env` and set values for your local database and session:

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=crm_db
DB_USER=crm_user
DB_PASSWORD=change_this_password
SESSION_SECRET=replace_with_a_long_random_secret
PORT=3000
```

The application falls back to `127.0.0.1`, database `crm_db`, user `root`, an empty password, and port `3000` when values are not supplied. Set explicit values in `.env` for normal use.

### 4. Start the application

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in a browser. To use another port for a local run:

```powershell
$env:PORT=3001; npm start
```

For development with automatic restarts, use the installed development dependency:

```bash
npx nodemon app.js
```

## Usage

### Getting started

1. Open `/auth/register` and create an account.
2. Wait for an owner to approve the account.
3. Sign in through `/auth/login`.
4. Use the dashboard for your role to manage customers and team activity.

New registrations are stored with `is_approved = 0`. An owner must approve them from the owner dashboard before they can sign in.

### Customer pipeline

Customer records can be tracked through these stages:

1. `phone_call`
2. `personal_interview`
3. `location_visit`
4. `contract_signed`

A customer is shown in the danger zone when it has remained outside `contract_signed` for more than 14 days from its current stage start date.

### Useful pages

| Page                  | Path                     | Description                                |
| --------------------- | ------------------------ | ------------------------------------------ |
| Login                 | `/auth/login`            | Sign in to an approved account             |
| Registration          | `/auth/register`         | Request an account                         |
| Sales dashboard       | `/sales-dashboard`       | View assigned customers and sales metrics  |
| Team leader dashboard | `/team-leader-dashboard` | View team members and team customer counts |
| Customer list         | `/customers`             | View assigned customers                    |
| Add customer          | `/customers/create`      | Create a customer record                   |
| Owner dashboard       | `/owner`                 | Manage the organization and approvals      |
| Owner customer list   | `/owner/customers-list`  | View and filter all customers              |
| Profile               | `/profile`               | View the current user profile              |

## Technology Stack

### Backend

- **Node.js** - JavaScript runtime
- **Express 4** - HTTP server and routing
- **MySQL2** - Promise-based MySQL connection pool
- **Passport and passport-local** - Local username/password authentication
- **bcrypt** - Password hashing and verification
- **express-session** - Login session handling
- **express-validator** - Request validation dependency

### Frontend

- **EJS** - Server-side HTML templates
- **CSS3** - Responsive application styling
- **JavaScript** - Browser-side interaction
- **i18n** - English and Arabic translations with RTL support

## Database Schema

The Node application reads and writes these main tables from `crm_db.sql`:

| Table                           | Purpose                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| `auth_user`                     | User accounts and bcrypt password hashes                       |
| `webapp_userrole`               | Role, phone, team number, and approval status                  |
| `webapp_customer`               | Customer details, pipeline stage, dates, and assigned user     |
| `webapp_customerstagehistory`   | Customer stage transition history                              |
| `webapp_monthlysalesstatistics` | Monthly sales statistics                                       |
| `webapp_salesteammapping`       | Sales representative to team leader assignments                |
| `webapp_permissiongrant`        | Extra user permissions such as edit, delete, or reset password |

```mermaid
erDiagram
    AUTH_USER ||--o| USER_ROLE : has
    AUTH_USER ||--o{ CUSTOMER : owns
    AUTH_USER ||--o{ SALES_TEAM_MAPPING : assigned
    AUTH_USER ||--o{ PERMISSION_GRANT : receives
    CUSTOMER ||--o{ CUSTOMER_STAGE_HISTORY : records

    AUTH_USER {
        int id PK
        string username
        string password
        boolean is_active
    }
    USER_ROLE {
        int user_id FK
        string role
        string team_number
        boolean is_approved
    }
    CUSTOMER {
        int id PK
        string first_name
        string last_name
        string phone
        string current_stage
        int sales_rep_id FK
    }
```

## Security

- Passwords are hashed with bcrypt before storage.
- Passport serializes only the user ID into the session.
- Role guards restrict owner and team-leader routes.
- Customer access is checked against the owner, assigned sales representative, team leader, or granted permissions.
- Database queries use parameterized statements through the MySQL2 pool.
- Set a strong, unique `SESSION_SECRET` and do not commit `.env`.
- Use HTTPS, secure session-cookie settings, a persistent production session store, and CSRF protection before deploying publicly.
- Review and remove any seed or test accounts from the imported database before production use.

## Development Notes

The repository currently defines only a `start` script and does not include an automated test suite. Run the application locally and verify login, role approval, customer assignment, stage filtering, and permission checks after changes.

The SQL dump was exported from a Django-backed database and retains Django table names. This is expected by the current Node models and should be preserved unless the model queries and migration strategy are updated together.

## Contributing

1. Create a feature branch.

   ```bash
   git checkout -b feature/your-change
   ```

2. Make the smallest focused change that addresses the issue.
3. Verify the affected user flow locally.
4. Update this README when setup, routes, roles, or configuration change.
5. Open a pull request with a clear description and verification notes.

## License

No license file is currently included in this repository. Add a `LICENSE` file before distributing the project publicly.

## Author

Basel Yasser

- Portfolio: [MyPortfolio.com](https://basel-portfolio.lovable.app/)
- Email: [baselderbala1@gmail.com](mailto:baselderbala1@gmail.com)

---

<div align="center">

Built with Node.js, Express, EJS, and MySQL.

</div>
