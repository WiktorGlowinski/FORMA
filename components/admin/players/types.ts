export interface PlayerItem {
  id: string;
  first_name: string;
  last_name: string;
  jersey_number: number | null;
  birth_year: number;
  birth_date?: string | null;
  avatar_url?: string | null;
  phone?: string | null;
  email?: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  parent_email?: string | null;
  preferred_survey_recipient?: string | null;
  is_active: boolean;
  current_team_id: string | null;
  teams: { id: string; name: string } | null;
}

export interface TeamChoice {
  id: string;
  name: string;
  is_active: boolean;
}
