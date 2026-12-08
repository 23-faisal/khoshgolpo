import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

const userSchema = new Schema(
  {
    email: { type: String, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 32 },
    image: { type: String },
    passwordHash: { type: String, select: false },
    isGuest: { type: Boolean, required: true, default: false },
    guestExpiresAt: { type: Date },
    guestLoginTokenHash: { type: String, select: false },
    guestLoginTokenExpiresAt: { type: Date, select: false },
    lastSeen: { type: Date },
  },
  { timestamps: true },
);

// Unique email for registered users. Guests have no email and are excluded by the sparse index.
userSchema.index({ email: 1 }, { unique: true, sparse: true, name: "email_unique" });

// Guests are removed 7 days after creation. Related data is cascaded by the cleanup job.
userSchema.index({ guestExpiresAt: 1 }, { expireAfterSeconds: 0, name: "guest_ttl" });

// Guest display names are unique, while normal users may share a display name.
userSchema.index(
  { displayName: 1 },
  {
    unique: true,
    partialFilterExpression: { isGuest: true },
    name: "guest_display_name_unique",
  },
);

export type UserRecord = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserRecord>;

export const User: Model<UserRecord> =
  (models.User as Model<UserRecord> | undefined) ?? model<UserRecord>("User", userSchema);
