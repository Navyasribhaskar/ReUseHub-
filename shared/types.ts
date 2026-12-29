export type UserRole =
  | 'general'
  | 'donor'
  | 'recipient'
  | 'ngo'
  | 'food_business'
  | 'volunteer'
  | 'admin';

export const SELECTABLE_ROLES: { id: Exclude<UserRole, 'admin'>; label: string; description: string }[] = [
  { id: 'general', label: 'General User', description: 'Browse, request, and participate across the community.' },
  { id: 'donor', label: 'Donor', description: 'Share reusable items or household surplus food.' },
  { id: 'recipient', label: 'Recipient', description: 'Request free donations or affordable essentials.' },
  { id: 'ngo', label: 'NGO / Shelter', description: 'Manage verified community organization collections.' },
  { id: 'food_business', label: 'Restaurant / Food Business', description: 'Donate surplus fresh food from commercial kitchens.' },
  { id: 'volunteer', label: 'Volunteer / Delivery Partner', description: 'Transport items and surplus food across neighborhoods.' },
];

export const ITEM_CATEGORIES = [
  'Clothing and footwear',
  'Books',
  'Educational materials',
  'Furniture',
  'Electronics',
  'Household essentials',
  'Toys',
  'Stationery',
  'Appliances',
  'Other reusable goods',
] as const;

export const ITEM_CONDITIONS = [
  'New',
  'Like New',
  'Good',
  'Fair',
  'Usable',
] as const;

export const FOOD_CATEGORIES = [
  'Cooked Meals',
  'Bakery & Bread',
  'Fresh Produce',
  'Packaged Dry Goods',
  'Dairy & Refrigerated',
  'Beverages',
  'Mixed Surplus',
] as const;

export const DIETARY_TYPES = [
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'non_vegetarian', label: 'Non-vegetarian' },
] as const;

export const DONOR_TYPES = [
  { id: 'household', label: 'Individual Household' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'cafe', label: 'Cafe' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'business', label: 'Food Business' },
] as const;

export const RECIPIENT_PREFERENCES = [
  'NGOs and shelters',
  'Community kitchens',
  'Community distribution points',
  'Direct distribution to people in need',
  'Any suitable recipient',
] as const;

export const ORG_CATEGORIES = [
  'NGO',
  'Shelter',
  'Community Kitchen',
  'Community Organization',
] as const;

export type ListingType = 'free' | 'exchange';
export type ListingStatus = 'available' | 'reserved' | 'completed' | 'unavailable';
export type ItemRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';
export type DietaryType = 'vegetarian' | 'non_vegetarian' | 'vegan';
export type DonorType = 'household' | 'restaurant' | 'hotel' | 'cafe' | 'bakery' | 'business';
export type DistributionMethod = 'organization' | 'direct';
export type FoodDonationStatus =
  | 'available'
  | 'reserved'
  | 'picked_up'
  | 'distributed'
  | 'cancelled'
  | 'expired';
export type OrgVerificationStatus = 'pending' | 'approved' | 'rejected';
export type DeliveryMode = 'volunteer' | 'paid';
export type DeliveryStatus = 'open' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';
export type ReportTargetType = 'listing' | 'food_donation' | 'user' | 'organization' | 'delivery_task';
export type ReportStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';

export const DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  open: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'cancelled', 'open'],
  picked_up: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const FOOD_TRANSITIONS: Record<FoodDonationStatus, FoodDonationStatus[]> = {
  available: ['reserved', 'cancelled', 'expired'],
  reserved: ['picked_up', 'distributed', 'available', 'cancelled'],
  picked_up: ['distributed', 'cancelled'],
  distributed: [],
  cancelled: [],
  expired: [],
};

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  location: string;
  bio: string;
  primaryRole: UserRole;
  roles: UserRole[];
  isSuspended: boolean;
  suspendedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  ownerUserId: string;
  name: string;
  category: string;
  registrationInfo: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  serviceArea: string;
  description: string;
  verificationDocs: string[];
  status: OrgVerificationStatus;
  verificationNotes: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Listing {
  id: string;
  ownerUserId: string;
  ownerName?: string;
  ownerPhone?: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  quantity: number;
  city: string;
  pickupArea: string;
  listingType: ListingType;
  price: number;
  images: string[];
  status: ListingStatus;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemRequest {
  id: string;
  listingId: string;
  listingTitle?: string;
  listingType?: ListingType;
  listingPrice?: number;
  listingCity?: string;
  listingPickupArea?: string;
  requesterUserId: string;
  requesterName?: string;
  requesterContact?: string;
  ownerUserId: string;
  ownerName?: string;
  ownerContact?: string;
  message: string;
  quantityRequested: number;
  handoverMethod: 'pickup' | 'delivery';
  status: ItemRequestStatus;
  collectionNotes: string;
  collectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FoodDonation {
  id: string;
  donorUserId: string;
  donorName?: string;
  donorContact?: string;
  donorType: DonorType;
  foodName: string;
  description: string;
  quantityText: string;
  estimatedServings: number;
  category: string;
  dietaryType: DietaryType;
  prepDate: string;
  prepTime: string;
  collectionDeadline: string;
  storageInfo: string;
  packagingDetails: string;
  allergens: string;
  city: string;
  pickupLocation: string;
  recipientPreference: string;
  safetyConfirmed: boolean;
  distributionMethod: DistributionMethod;
  status: FoodDonationStatus;
  reservedByUserId: string | null;
  reservedByName?: string;
  reservedByOrgId: string | null;
  reservedByOrgName?: string;
  reservedAt: string | null;
  pickedUpAt: string | null;
  receivedAt: string | null;
  distributedAt: string | null;
  handoverNotes: string;
  images: string[];
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTask {
  id: string;
  creatorUserId: string;
  creatorName?: string;
  linkedType: 'item_request' | 'food_donation';
  linkedId: string;
  title: string;
  notes: string;
  mode: DeliveryMode;
  fee: number;
  currency: string;
  pickupArea: string;
  pickupCity: string;
  dropoffArea: string;
  dropoffCity: string;
  status: DeliveryStatus;
  assignedDriverUserId: string | null;
  assignedDriverName?: string;
  assignedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  failureReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface DistributionRecord {
  id: string;
  sourceType: 'food_donation' | 'item_request';
  sourceId: string;
  organizationId: string | null;
  organizationName?: string;
  distributedByUserId: string;
  method: DistributionMethod;
  mealsDistributed: number;
  itemsTransferred: number;
  estimatedWasteKg: number;
  recipientGroup: string;
  notes: string;
  recordedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  linkView: string;
  linkId: string;
  readAt: string | null;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterUserId: string;
  reporterName?: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details: string;
  status: ReportStatus;
  adminNotes: string;
  reviewedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntry {
  id: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  actorName?: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface ImpactMetrics {
  itemsTransferred: number;
  completedFoodDonations: number;
  estimatedMealsDistributed: number;
  activeDonors: number;
  verifiedOrganizations: number;
  completedVolunteerDeliveries: number;
  completedPaidDeliveries: number;
  estimatedWasteDivertedKg: number;
  openListings: number;
  availableFoodDonations: number;
  openDeliveries: number;
  monthlyActivity: {
    month: string;
    itemsTransferred: number;
    mealsDistributed: number;
    volunteerDeliveries: number;
  }[];
  computedAt: string;
}

export type AppView =
  | 'home'
  | 'marketplace'
  | 'food-rescue'
  | 'deliveries'
  | 'organizations'
  | 'impact'
  | 'about'
  | 'auth'
  | 'profile'
  | 'notifications'
  | 'admin';

export const STATIC_MEDIA = {
  // Authentic Indian documentary photography (human-facing slots)
  hero: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  marketplace: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  foodRescue: '/src/assets/images/indian_giving_volunteer_handover_1798549720303.jpg',
  distribution: '/src/assets/images/indian_after_family_meal_1798549722482.jpg',
  delivery: '/src/assets/images/indian_giving_volunteer_handover_1798549720303.jpg',
  docVolunteersDistribution: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  docDonorClothing: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  docFamilyReceiving: '/src/assets/images/indian_after_family_meal_1798549722482.jpg',
  docVolunteerCargoBike: '/src/assets/images/indian_giving_volunteer_handover_1798549720303.jpg',
  docRestaurantRescue: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  docCommunityMeal: '/src/assets/images/indian_after_family_meal_1798549722482.jpg',
  storyChildSchoolbag: '/src/assets/images/indian_before_schoolchild_1798549718704.jpg',
  storyWardrobeClothes: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  storyWarmMealDelivery: '/src/assets/images/indian_giving_volunteer_handover_1798549720303.jpg',
  storyCommunityHands: '/src/assets/images/indian_community_volunteers_food_1798549720316.jpg',
  storyGroceriesHome: '/src/assets/images/indian_after_family_meal_1798549722482.jpg',
  empathyBeforeEmptyTable: '/src/assets/images/indian_before_kitchen_mother_1798549716792.jpg',
  empathyBeforeElderlyHome: '/src/assets/images/indian_before_elderly_man_1798549718548.jpg',
  empathyBeforeChildStudies: '/src/assets/images/indian_before_schoolchild_1798549718704.jpg',
  empathyBeforeFamilyGrocery: '/src/assets/images/indian_before_kitchen_mother_1798549716792.jpg',
  empathyGivingCompassionHands: '/src/assets/images/indian_giving_volunteer_handover_1798549720303.jpg',
  empathyAfterWarmSmiles: '/src/assets/images/indian_after_family_meal_1798549722482.jpg',
  // Object & food-only images (preserved unchanged)
  winterClothing: '/src/assets/images/item_winter_clothing_1798083357095.jpg',
  booksStudy: '/src/assets/images/item_books_study_1798083360706.jpg',
  furnitureChair: '/src/assets/images/item_furniture_chair_1798083358906.jpg',
  electronicsLaptop: '/src/assets/images/item_electronics_laptop_1798083359311.jpg',
  woodenToys: '/src/assets/images/item_wooden_toys_1798086208599.jpg',
  kitchenAppliance: '/src/assets/images/item_kitchen_appliance_1798086208932.jpg',
  cookedMeals: '/src/assets/images/food_cooked_meals_1798083359043.jpg',
  freshProduce: '/src/assets/images/food_fresh_produce_1798083359635.jpg',
  dryGoods: '/src/assets/images/food_dry_goods_1798086209345.jpg',
  cafeBeverages: '/src/assets/images/food_cafe_beverages_1798086209695.jpg',
  // Sample review Indian profile portraits
  reviewerAnanyaNair: '/src/assets/images/reviewer_ananya_nair_1798550252295.jpg',
  reviewerRajeshKulkarni: '/src/assets/images/reviewer_rajesh_kulkarni_1798550253027.jpg',
  reviewerMeenakshiIyer: '/src/assets/images/reviewer_meenakshi_iyer_1798550253490.jpg',
  reviewerVikramjitSingh: '/src/assets/images/reviewer_vikramjit_singh_1798550253030.jpg',
  reviewerFarhanaShaikh: '/src/assets/images/reviewer_farhana_shaikh_1798550253625.jpg',
  reviewerSureshBabu: '/src/assets/images/reviewer_suresh_babu_1798550253493.jpg',
} as const;
