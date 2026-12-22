export type Bed = {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
};

export type Crop = {
  id: number;
  name: string;
  normalized_name: string;
};

export type Planting = {
  id: number;
  bed_id: number;
  bed_name: string;
  crop_id: number;
  crop_name: string;
  variety: string | null;
  planted_on: string;
  quantity: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type BedInput = {
  name: string;
  description?: string;
};

export type PlantingInput = {
  bedId: number;
  cropName: string;
  variety?: string;
  plantedOn: string;
  quantity?: string;
  notes?: string;
};
