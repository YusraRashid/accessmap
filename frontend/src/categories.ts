import { colors } from "@/src/theme";

export type CategoryKey = "facilities" | "access" | "food" | "parking";

export interface SectionCheckbox {
  key: string;
  label: string;
}

export interface CategoryDef {
  key: CategoryKey;
  title: string;
  iconName: string;
  color: string;
  ratingLabel: string;
  checkboxes: SectionCheckbox[];
}

export const CATEGORIES: CategoryDef[] = [
  {
    key: "facilities",
    title: "Facilities",
    iconName: "body",
    color: colors.categories.facilities,
    ratingLabel: "Cleanliness Rating",
    checkboxes: [
      { key: "disabled_bathrooms", label: "Disabled Bathrooms Available" },
      { key: "changing_places", label: "Changing Places Facility Available" },
      { key: "radar_key", label: "RADAR Key Required" },
      { key: "multiple_toilets", label: "Multiple Toilets Around Site" },
    ],
  },
  {
    key: "access",
    title: "Access",
    iconName: "accessibility",
    color: colors.categories.access,
    ratingLabel: "Path Smoothness Rating",
    checkboxes: [
      { key: "elevators", label: "Elevators / Lifts Available" },
      { key: "ramps", label: "Ramps Available" },
    ],
  },
  {
    key: "food",
    title: "Food & Dining",
    iconName: "restaurant",
    color: colors.categories.food,
    ratingLabel: "Cleanliness Rating",
    checkboxes: [
      { key: "wheelchair_tables", label: "Wheelchair Accessible Tables" },
      { key: "ramp_dining", label: "Ramp Access to Dining Area" },
      { key: "allergen_friendly", label: "Allergen Friendly Options" },
      { key: "vegan", label: "Vegan Options" },
      { key: "vegetarian", label: "Vegetarian Options" },
      { key: "halal", label: "Halal Options" },
      { key: "kosher", label: "Kosher Options" },
      { key: "gluten_free", label: "Gluten-Free Options" },
      { key: "dairy_free", label: "Dairy-Free Options" },
    ],
  },
  {
    key: "parking",
    title: "Parking",
    iconName: "car",
    color: colors.categories.parking,
    ratingLabel: "Overall Parking Accessibility Rating",
    checkboxes: [
      { key: "disabled_spaces", label: "Designated Disabled Spaces Available" },
      { key: "close_to_entrance", label: "Parking is Close to Entrance" },
      { key: "toilets_close", label: "Toilets Close to Parking Entrance" },
      { key: "smooth_surface", label: "Car Park Surface is Smooth/Paved" },
    ],
  },
];

export function getCategory(key: CategoryKey) {
  return CATEGORIES.find((c) => c.key === key)!;
}
