import mongoose from 'mongoose';

// Persistent, atomic sequence counters. One document per (purpose, organization),
// e.g. _id "employeeId:<organizationObjectId>". `seq` is the last number ALLOCATED
// (never decremented), so deleted or failed allocations are never reused.
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, min: 0, default: 0 },
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: true } }
);

export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);
