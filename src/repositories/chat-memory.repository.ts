import { connectToDatabase } from "@/lib/mongodb";
import { ChatMemoryModel } from "@/models/chat-memory.model";
import { ChatUserSettingsModel } from "@/models/chat-user-settings.model";

/**
 * Long-term memory and its per-user switch. Reads, updates and deletes are all
 * filtered by the authenticated user id.
 */
export const chatMemoryRepository = {
  async getSettings(userId: string) {
    await connectToDatabase();
    return ChatUserSettingsModel.findOne({ userId }).lean();
  },

  async setMemoryEnabled(userId: string, enabled: boolean) {
    await connectToDatabase();
    return ChatUserSettingsModel.findOneAndUpdate(
      { userId },
      { $set: { memoryEnabled: enabled } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
  },

  async list(userId: string, limit = 50) {
    await connectToDatabase();
    return ChatMemoryModel.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean();
  },

  async findByContent(userId: string, content: string) {
    await connectToDatabase();
    return ChatMemoryModel.findOne({ userId, content }).lean();
  },

  async create(userId: string, content: string) {
    await connectToDatabase();
    return ChatMemoryModel.create({ userId, content });
  },

  async deleteOne(userId: string, id: string) {
    await connectToDatabase();
    return ChatMemoryModel.findOneAndDelete({ _id: id, userId }).lean();
  },

  async deleteAll(userId: string) {
    await connectToDatabase();
    return ChatMemoryModel.deleteMany({ userId });
  },

  async count(userId: string) {
    await connectToDatabase();
    return ChatMemoryModel.countDocuments({ userId });
  },
};
