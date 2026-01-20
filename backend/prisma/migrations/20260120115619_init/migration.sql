-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'admin',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "towns" (
    "town_id" TEXT NOT NULL PRIMARY KEY,
    "town_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "borrowers" (
    "borrower_id" TEXT NOT NULL PRIMARY KEY,
    "full_name" TEXT NOT NULL,
    "parent_name" TEXT NOT NULL,
    "spouse_name" TEXT,
    "age" INTEGER NOT NULL,
    "phone_number" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "documents" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "town_id" TEXT NOT NULL,
    "group_id" TEXT,
    CONSTRAINT "borrowers_town_id_fkey" FOREIGN KEY ("town_id") REFERENCES "towns" ("town_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "borrowers_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups" ("group_id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "groups" (
    "group_id" TEXT NOT NULL PRIMARY KEY,
    "group_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "town_id" TEXT NOT NULL,
    "group_leader_id" TEXT NOT NULL,
    CONSTRAINT "groups_town_id_fkey" FOREIGN KEY ("town_id") REFERENCES "towns" ("town_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "groups_group_leader_id_fkey" FOREIGN KEY ("group_leader_id") REFERENCES "borrowers" ("borrower_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "loans" (
    "loan_id" TEXT NOT NULL PRIMARY KEY,
    "loan_type" TEXT NOT NULL,
    "lending_amount" DECIMAL NOT NULL,
    "emi_amount" DECIMAL NOT NULL,
    "tenure_value" INTEGER NOT NULL,
    "tenure_type" TEXT NOT NULL,
    "interest_amount" DECIMAL NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "emi_count" INTEGER NOT NULL,
    "loan_status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "joining_week" INTEGER,
    "upfront_paid" DECIMAL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "parent_loan_id" TEXT,
    "borrower_id" TEXT,
    "group_id" TEXT,
    CONSTRAINT "loans_parent_loan_id_fkey" FOREIGN KEY ("parent_loan_id") REFERENCES "loans" ("loan_id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "loans_borrower_id_fkey" FOREIGN KEY ("borrower_id") REFERENCES "borrowers" ("borrower_id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "loans_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups" ("group_id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "loan_distributions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "amount" DECIMAL NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loan_id" TEXT NOT NULL,
    "borrower_id" TEXT NOT NULL,
    CONSTRAINT "loan_distributions_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans" ("loan_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "loan_distributions_borrower_id_fkey" FOREIGN KEY ("borrower_id") REFERENCES "borrowers" ("borrower_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "emi_schedules" (
    "emi_id" TEXT NOT NULL PRIMARY KEY,
    "emi_number" INTEGER NOT NULL,
    "due_date" DATETIME NOT NULL,
    "emi_amount" DECIMAL NOT NULL,
    "principal_component" DECIMAL NOT NULL,
    "interest_component" DECIMAL NOT NULL,
    "paid_principal" DECIMAL NOT NULL DEFAULT 0,
    "paid_interest" DECIMAL NOT NULL DEFAULT 0,
    "balance_amount" DECIMAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "last_updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loan_id" TEXT NOT NULL,
    CONSTRAINT "emi_schedules_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans" ("loan_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "payment_id" TEXT NOT NULL PRIMARY KEY,
    "payment_date" DATETIME NOT NULL,
    "amount_paid" DECIMAL NOT NULL,
    "payment_type" TEXT NOT NULL,
    "collected_by" TEXT NOT NULL,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "loan_id" TEXT NOT NULL,
    CONSTRAINT "payments_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans" ("loan_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_mode_splits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "mode" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "payment_id" TEXT NOT NULL,
    CONSTRAINT "payment_mode_splits_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments" ("payment_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "allocation_id" TEXT NOT NULL PRIMARY KEY,
    "principal_allocated" DECIMAL NOT NULL,
    "interest_allocated" DECIMAL NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payment_id" TEXT NOT NULL,
    "emi_id" TEXT NOT NULL,
    CONSTRAINT "payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments" ("payment_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_allocations_emi_id_fkey" FOREIGN KEY ("emi_id") REFERENCES "emi_schedules" ("emi_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entity_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT,
    CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "loan_distributions_loan_id_borrower_id_key" ON "loan_distributions"("loan_id", "borrower_id");

-- CreateIndex
CREATE UNIQUE INDEX "emi_schedules_loan_id_emi_number_key" ON "emi_schedules"("loan_id", "emi_number");
