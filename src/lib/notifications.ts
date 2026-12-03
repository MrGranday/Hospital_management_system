export type NotificationTone = "critical" | "warning" | "success" | "info";

export type NotificationFeedItem = {
  id: string;
  type: NotificationTone;
  title: string;
  message: string;
  createdAt: string;
  route: string;
};
