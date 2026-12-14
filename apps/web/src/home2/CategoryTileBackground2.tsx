import { useEffect, useState } from "react";
import { categoryTileImage } from "../data/category-tiles";

type CategoryTileBackgroundProps = {
  categoryId: string;
  imageUrl?: string | null;
  className?: string;
};

export function CategoryTileBackground({
  categoryId,
  imageUrl,
  className = "category-tiles__bg",
}: CategoryTileBackgroundProps) {
  const fallback = categoryTileImage(categoryId, null);
  const primary = categoryTileImage(categoryId, imageUrl);
  const [src, setSrc] = useState(primary);

  useEffect(() => {
    setSrc(primary);
  }, [primary]);

  return (
    <img
      className={`${className} category-tiles__bg-img`}
      src={src}
      alt=""
      aria-hidden
      onError={() => {
        setSrc((current) => (current === fallback ? current : fallback));
      }}
    />
  );
}
