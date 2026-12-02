import {
  LayoutDashboard, Shirt, Boxes, Truck, ShoppingCart, Warehouse, Users, Wallet, ShieldCheck,
} from "lucide-react";

export const navItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard, adminOnly: false },
  { title: "Products", url: "/products", icon: Shirt, adminOnly: false },
  { title: "Inventory", url: "/inventory", icon: Boxes, adminOnly: false },
  { title: "Suppliers & Purchasing", url: "/purchasing", icon: Truck, adminOnly: false },
  { title: "Sales Orders", url: "/sales-orders", icon: ShoppingCart, adminOnly: false },
  { title: "Warehouse", url: "/warehouse", icon: Warehouse, adminOnly: false },
  { title: "Customers", url: "/customers", icon: Users, adminOnly: false },
  { title: "Finance", url: "/finance", icon: Wallet, adminOnly: false },
  { title: "Users & Roles", url: "/users", icon: ShieldCheck, adminOnly: true },
] as const;

export const roleLabels: Record<string, string> = {
  admin: "Admin",
  sales: "Sales",
  purchasing: "Purchasing",
  warehouse: "Warehouse",
  finance: "Finance",
};
