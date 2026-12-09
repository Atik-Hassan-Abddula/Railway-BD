export const TRAIN_STATUSES = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  MAINTENANCE: "MAINTENANCE",
} as const;

export type TrainStatus = (typeof TRAIN_STATUSES)[keyof typeof TRAIN_STATUSES];

export const TRAIN_STATUS_VALUES = Object.values(TRAIN_STATUSES) as [
  TrainStatus,
  ...TrainStatus[],
];

export const TRAIN_TYPES = {
  INTERCITY: "INTERCITY",
  MAIL_EXPRESS: "MAIL_EXPRESS",
  LOCAL: "LOCAL",
  DEMU: "DEMU",
  OTHER: "OTHER",
} as const;

export type TrainType = (typeof TRAIN_TYPES)[keyof typeof TRAIN_TYPES];

export const TRAIN_TYPE_VALUES = Object.values(TRAIN_TYPES) as [TrainType, ...TrainType[]];
