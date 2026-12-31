import mongoose, { Schema, type Document } from 'mongoose';

export interface SearchAlertDoc extends Document {
  email: string;
  alertKey: string;
  service?: string;
  suburb?: string;
  state?: string;
  /** The map point of the suburb, so the alert covers the same 20 miles as the search it was made from. */
  lat?: number;
  lng?: number;
  query?: string;
  status: 'pending' | 'active' | 'unsubscribed';
  verificationTokenHash?: string;
  unsubscribeTokenHash: string;
  verifiedAt?: Date;
  lastCheckedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<SearchAlertDoc>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    alertKey: { type: String, required: true, unique: true, index: true },
    service: String,
    suburb: String,
    state: String,
    lat: Number,
    lng: Number,
    query: String,
    status: { type: String, enum: ['pending', 'active', 'unsubscribed'], default: 'pending', index: true },
    verificationTokenHash: { type: String, index: true, sparse: true },
    unsubscribeTokenHash: { type: String, required: true, unique: true, index: true },
    verifiedAt: Date,
    lastCheckedAt: Date,
  },
  { timestamps: true },
);

export default mongoose.model<SearchAlertDoc>('SearchAlert', schema);