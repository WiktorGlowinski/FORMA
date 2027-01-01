export type ClubInviteStatus = "pending" | "accepted" | "unknown";

export type ClubAdminInfo = {
  id: string;
  fullName: string;
  email: string;
  inviteStatus: ClubInviteStatus;
};
