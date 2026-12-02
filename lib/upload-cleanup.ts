import { deletePrivateAsset, type CloudinaryResourceType } from "@/lib/cloudinary";

export async function deleteOrderFileAsset(order: {
  cloudinaryPublicId: string;
  cloudinaryResourceType: CloudinaryResourceType;
}): Promise<boolean> {
  return deletePrivateAsset(order.cloudinaryPublicId, order.cloudinaryResourceType);
}
