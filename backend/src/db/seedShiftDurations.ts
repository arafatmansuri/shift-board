import mongoose from "mongoose";
import { connectDB } from ".";
import { Shift } from "../models/shiftModel";
import { calculateDuration } from "../services/calculateShiftDuration";

const BATCH_SIZE = 500;
const TIME_PATTERN = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;

const seedShiftDurations = async () => {
  await connectDB();

  let updated = 0;
  let skipped = 0;
  let operations: Parameters<typeof Shift.bulkWrite>[0] = [];

  try {
    const cursor = Shift.find({}, { startTime: 1, endTime: 1 }).lean().cursor();

    for await (const shift of cursor) {
      if (
        typeof shift.startTime !== "string" ||
        typeof shift.endTime !== "string" ||
        !TIME_PATTERN.test(shift.startTime) ||
        !TIME_PATTERN.test(shift.endTime)
      ) {
        console.error(
          `Skipping shift ${shift._id}: invalid or missing shift times`,
        );
        skipped += 1;
        continue;
      }

      const durationMinutes = calculateDuration(shift.startTime, shift.endTime);
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
        console.error(
          `Skipping shift ${shift._id}: end time must be later than start time`,
        );
        skipped += 1;
        continue;
      }

      operations.push({
        updateOne: {
          filter: { _id: shift._id },
          update: { $set: { durationMinutes } },
        },
      });

      if (operations.length === BATCH_SIZE) {
        await Shift.bulkWrite(operations);
        updated += operations.length;
        operations = [];
      }
    }

    if (operations.length > 0) {
      await Shift.bulkWrite(operations);
      updated += operations.length;
    }

    console.log(`Updated duration for ${updated} shifts; skipped ${skipped}.`);
    if (skipped > 0) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
};

seedShiftDurations().catch((error: unknown) => {
  console.error("Failed to update shift durations:", error);
  process.exitCode = 1;
});
