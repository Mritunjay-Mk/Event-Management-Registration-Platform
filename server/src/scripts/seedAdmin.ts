import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "../config/db.js";
import { Organization } from "../models/Organization.js";

function getArg(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : undefined;
}

const seedSchema = z.object({
  email: z.string().trim().email("Provide a valid admin email").toLowerCase(),
  password: z.string().min(8, "Admin password must be at least 8 characters"),
  name: z.string().trim().min(2).max(100).default("EventCraft Site Manager"),
  phone: z.string().trim().min(7).max(20).default("+91 9999999999"),
});

const rawInput = {
  email: getArg("email") ?? process.env.ADMIN_EMAIL,
  password: getArg("password") ?? process.env.ADMIN_PASSWORD,
  name: getArg("name") ?? process.env.ADMIN_NAME ?? "EventCraft Site Manager",
  phone: getArg("phone") ?? process.env.ADMIN_PHONE ?? "+91 9999999999",
};

const parsed = seedSchema.safeParse(rawInput);

if (!parsed.success) {
  console.error(
    "[admin:seed] Invalid or missing credentials:",
    parsed.error.flatten().fieldErrors
  );
  console.error(
    "Usage: npm run admin:seed --workspace=server -- --email=<email> --password=<password> [--name=<name>] [--phone=<phone>]"
  );
  process.exit(1);
}

const { email, password, name, phone } = parsed.data;
let conn = null;

try {
  conn = await connectDB();
  if (!conn) {
    throw new Error("Database connection unavailable. Set MONGODB_URI in server/.env.");
  }

  const replaceExisting = process.argv.slice(2).includes("--replace");
  const otherAdmin = await Organization.findOne({
    role: "admin",
    email: { $ne: email },
  }).select("email");

  if (otherAdmin && !replaceExisting) {
    throw new Error(
      `A Site Manager admin already exists (${otherAdmin.email}). Only one Site Manager admin is allowed (pass --replace to transfer admin role).`
    );
  }

  if (otherAdmin && replaceExisting) {
    await Organization.updateMany(
      { role: "admin", email: { $ne: email } },
      { $set: { role: "org" } }
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await Organization.findOne({ email });

  if (existing) {
    existing.passwordHash = passwordHash;
    existing.role = "admin";
    existing.isActive = true;
    existing.isEmailVerified = true;
    await existing.save();
    console.log(`[admin:seed] Updated existing admin account: ${existing.name} (${existing.email})`);
  } else {
    const created = await Organization.create({
      name,
      email,
      phone,
      passwordHash,
      description: "Platform Site Manager Administrator",
      logoUrl: "",
      role: "admin",
      isActive: true,
      isEmailVerified: true,
    });
    console.log(`[admin:seed] Created new admin account: ${created.name} (${created.email})`);
  }
} finally {
  if (conn) {
    await conn.disconnect();
  }
}
