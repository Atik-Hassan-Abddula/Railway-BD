import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { FareRuleModel, type FareRule } from "@/models/fare-rule.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface FareRuleListParams {
  page: number;
  limit: number;
  isActive?: boolean;
  trainType?: string;
  coachType?: string;
}

interface OverlapParams {
  trainType?: string;
  coachType?: string;
  effectiveFrom: Date;
  effectiveTo?: Date;
  excludeId?: string;
}

const FAR_FUTURE = new Date("9999-12-31T23:59:59.999Z");

function scopeConditions(trainType?: string, coachType?: string): QueryFilter<FareRule>[] {
  const conditions: QueryFilter<FareRule>[] = [];

  if (trainType) {
    conditions.push({ trainType });
  } else {
    conditions.push({ $or: [{ trainType: { $exists: false } }, { trainType: null }] });
  }

  if (coachType) {
    conditions.push({ coachType });
  } else {
    conditions.push({ $or: [{ coachType: { $exists: false } }, { coachType: null }] });
  }

  return conditions;
}

export const fareRuleRepository = {
  async list(params: FareRuleListParams) {
    await connectToDatabase();
    const filter: QueryFilter<FareRule> = {};
    if (params.isActive !== undefined) filter.isActive = params.isActive;
    if (params.trainType) filter.trainType = params.trainType;
    if (params.coachType) filter.coachType = params.coachType;

    const [items, total] = await Promise.all([
      FareRuleModel.find(filter)
        .sort({ effectiveFrom: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      FareRuleModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return FareRuleModel.findById(id).lean();
  },

  /** Finds an active rule whose effective range overlaps the candidate. */
  async findOverlapping(params: OverlapParams) {
    await connectToDatabase();

    const conditions: QueryFilter<FareRule>[] = [
      ...scopeConditions(params.trainType, params.coachType),
      { isActive: true },
      { effectiveFrom: { $lt: params.effectiveTo ?? FAR_FUTURE } },
      {
        $or: [
          { effectiveTo: { $exists: false } },
          { effectiveTo: null },
          { effectiveTo: { $gt: params.effectiveFrom } },
        ],
      },
    ];

    if (params.excludeId) {
      conditions.push({ _id: { $ne: params.excludeId } });
    }

    return FareRuleModel.findOne({ $and: conditions }).lean();
  },

  /**
   * Returns the most specific active rule for a journey at a point in time.
   * Coach-specific rules win over train-specific, which win over generic.
   */
  async findActiveForFare(params: {
    trainType?: string;
    coachType?: string;
    at?: Date;
  }): Promise<FareRule & { _id: unknown } | null> {
    await connectToDatabase();
    const at = params.at ?? new Date();

    const rules = await FareRuleModel.find({
      isActive: true,
      effectiveFrom: { $lte: at },
      $or: [
        { effectiveTo: { $exists: false } },
        { effectiveTo: null },
        { effectiveTo: { $gte: at } },
      ],
    }).lean();

    const compatible = rules.filter(
      (rule) =>
        (!rule.trainType || rule.trainType === params.trainType) &&
        (!rule.coachType || rule.coachType === params.coachType),
    );

    const specificity = (rule: (typeof compatible)[number]) =>
      (rule.coachType ? 2 : 0) + (rule.trainType ? 1 : 0);

    compatible.sort(
      (a, b) =>
        specificity(b) - specificity(a) ||
        b.effectiveFrom.getTime() - a.effectiveFrom.getTime(),
    );

    return compatible[0] ?? null;
  },

  async create(data: Partial<FareRule>) {
    await connectToDatabase();
    return FareRuleModel.create(data);
  },

  async updateById(id: string, data: Partial<FareRule>) {
    await connectToDatabase();
    return FareRuleModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },
};
