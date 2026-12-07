export type Role = "admin" | "member" | "child";

export type Family = {
  id: string;
  name: string;
  district: string;
  state: string;
  prayer_zone: string; // JAKIM e-Solat zone, e.g. WLY01
  parent_pin_hash?: string | null; // "salt:scrypt-hash", set by a parent on first use
  created_at: string;
};

export type Member = {
  id: string;
  family_id: string;
  name: string;
  nickname: string;
  role: Role;
  avatar_color: string;
  points: number;
  pin_hash?: string | null; // "salt:scrypt-hash", this member's own sign-in PIN
  created_at: string;
};

export type Chore = {
  id: string;
  family_id: string;
  title: string;
  points: number;
  repeat: "none" | "daily" | "weekly";
  assignee_id: string | null;
  due_date: string | null; // YYYY-MM-DD
  status: "todo" | "done";
  needs_photo: boolean;
  done_at: string | null;
  photo_note?: string | null; // what the photo check said, when proof was sent
  created_at: string;
};

export type PantryItem = {
  id: string;
  family_id: string;
  name: string;
  qty: number;
  unit: string;
  low_at: number;
  expires_on: string | null;
  location: "peti_sejuk" | "freezer" | "almari";
  created_at: string;
};

export type ShoppingItem = {
  id: string;
  family_id: string;
  item: string;
  qty: string | null;
  added_by: string | null;
  bought: boolean;
  created_at: string;
};

export type FamilyEvent = {
  id: string;
  family_id: string;
  title: string;
  starts_at: string; // ISO
  member_id: string | null;
  location: string | null;
  created_by: string | null;
  created_at: string;
};

export type Appliance = {
  id: string;
  family_id: string;
  name: string;
  brand: string | null;
  room: string | null;
  bought_on: string | null;
  warranty_ends: string | null;
  service_every_months: number | null;
  last_service: string | null;
  created_at: string;
};

export type Reminder = {
  id: string;
  family_id: string;
  title: string;
  due_at: string | null;
  member_id: string | null;
  done: boolean;
  created_at: string;
};

export type Message = {
  id: string;
  family_id: string;
  member_id: string | null;
  role: "user" | "assistant";
  text: string;
  tools_used: string[];
  brain: "offline" | "ilmu";
  created_at: string;
};

/** What the browser needs to know about who is talking. */
export type Speaker = Pick<Member, "id" | "name" | "role" | "avatar_color">;

export type Purchase = {
  id: string;
  family_id: string;
  shop: string;
  total: number;
  items: number;
  bought_on: string; // YYYY-MM-DD
  member_id: string | null;
  created_at: string;
};

/** A notice from any member to the whole family or to one person. read_by holds member ids. */
export type Announcement = {
  id: string;
  family_id: string;
  from_member: string | null;
  /** null = the whole family; otherwise a personal message to one member. */
  to_member: string | null;
  text: string;
  read_by: string[];
  created_at: string;
};
