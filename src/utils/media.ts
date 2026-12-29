export const HERO_IMAGE_URL = '/src/assets/images/koskii_login_hero_1798566638194.jpg';

const STORE_BANNERS: Record<string, string> = {
  bengaluru: '/src/assets/images/store_boutique_blr_1798566639713.jpg',
  mumbai: '/src/assets/images/store_boutique_bom_1798566640190.jpg',
  delhi: '/src/assets/images/store_boutique_bom_1798566640190.jpg',
  hyderabad: '/src/assets/images/store_boutique_blr_1798566639713.jpg',
  chennai: '/src/assets/images/store_boutique_maa_1798567054634.jpg',
};

const STORE_BANNER_LIST = [
  '/src/assets/images/store_boutique_blr_1798566639713.jpg',
  '/src/assets/images/store_boutique_bom_1798566640190.jpg',
  '/src/assets/images/store_boutique_maa_1798567054634.jpg',
];

export function getStoreBanner(city: string, id: number): string {
  const key = city.trim().toLowerCase();
  if (STORE_BANNERS[key]) {
    return STORE_BANNERS[key];
  }
  return STORE_BANNER_LIST[Math.abs(id) % STORE_BANNER_LIST.length];
}

export function getProductImage(category: string, sku: string, imageUrl?: string): string {
  if (imageUrl && imageUrl.trim()) {
    return imageUrl.trim();
  }
  const cat = category.trim().toLowerCase();
  if (cat.includes('anarkali') || sku.includes('ANA')) {
    return '/src/assets/images/product_anarkali_suit_1798567055690.jpg';
  }
  if (cat.includes('gown') || sku.includes('GWN')) {
    return '/src/assets/images/product_evening_gown_1798567056915.jpg';
  }
  if (cat.includes('saree') || cat.includes('dupatta') || sku.includes('SAR')) {
    return '/src/assets/images/product_silk_saree_1798566639905.jpg';
  }
  if (cat.includes('lehenga') || cat.includes('dress') || sku.includes('LEH')) {
    return '/src/assets/images/product_bridal_lehenga_1798566641932.jpg';
  }
  return '/src/assets/images/product_kurta_tailoring_1798566640631.jpg';
}

export function getCategoryBadgeClass(category: string): string {
  const cat = category.trim().toLowerCase();
  if (cat.includes('saree')) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (cat.includes('lehenga')) {
    return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
  if (cat.includes('kurta') || cat.includes('dupatta')) {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  }
  if (cat.includes('anarkali')) {
    return 'bg-violet-500/15 text-violet-300 border-violet-500/30';
  }
  if (cat.includes('gown')) {
    return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  }
  return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
}

export function getActivityBadge(eventType: string): { label: string; className: string } {
  switch (eventType) {
    case 'allocation':
      return {
        label: 'Allocation',
        className: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      };
    case 'sales':
      return {
        label: 'Sales',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      };
    case 'alert':
      return {
        label: 'Low Stock',
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      };
    case 'transfer':
      return {
        label: 'Transfer',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    default:
      return {
        label: 'Store Ops',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      };
  }
}
