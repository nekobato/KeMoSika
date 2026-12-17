/** Resolve stored assets per rendering environment. */
import { inject, type InjectionKey } from "vue";
import { getStoredImageSource } from "@shared/imageAssets";

export const displayImageKey: InjectionKey<typeof getStoredImageSource> = Symbol("displayImage");

/** Electron resolves media URLs. A browser supplies its authenticated object URLs. */
export const useDisplayImage = () => inject(displayImageKey, getStoredImageSource);
