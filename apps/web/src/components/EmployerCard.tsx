export type Employer = {
  id: string;
  name: string;
  industry: string;
  openRoles: number;
  rating?: number;
  location?: string;
  about?: string;
  benefits?: string[];
  website?: string;
};
