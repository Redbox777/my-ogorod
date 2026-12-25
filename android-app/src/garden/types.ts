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

export type CropCatalogItem = {
  id: number;
  slug: string;
  name: string;
  category: string;
  sowing_method: string;
  days_to_harvest_min: number | null;
  days_to_harvest_max: number | null;
  harvest_basis: string;
  sowing_depth_cm: string;
  plant_spacing_cm: string;
  row_spacing_cm: string;
  sunlight: string;
  watering: string;
  soil: string;
  harvest: string;
  repeat_sowing_days: number | null;
  care_notes: string;
  temperature?: string | null;
  diseases?: string | null;
  pests?: string | null;
  companions?: string | null;
  rotation?: string | null;
};

export type Planting = {
  id: number;
  bed_id: number;
  bed_name: string;
  crop_id: number;
  crop_name: string;
  crop_catalog_id: number | null;
  catalog_name: string | null;
  catalog_repeat_sowing_days: number | null;
  catalog_harvest_min: number | null;
  catalog_harvest_max: number | null;
  catalog_harvest_basis: string | null;
  catalog_slug: string | null;
  catalog_category: string | null;
  variety: string | null;
  planted_on: string;
  planting_method: 'sowing' | 'transplant' | 'bulb';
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
  cropName?: string;
  cropCatalogId?: number;
  variety?: string;
  plantedOn: string;
  plantingMethod?: 'sowing' | 'transplant' | 'bulb';
  quantity?: string;
  notes?: string;
};
