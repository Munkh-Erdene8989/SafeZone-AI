export interface PreparedImage {
  blob: Blob;
  previewUrl: string;
  warning: string | null;
  width: number;
  height: number;
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Зургийг уншиж чадсангүй. Өөр зураг сонгоно уу."));
    };
    image.src = url;
  });
}

function qualityWarning(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const width = 160;
  const height = Math.max(1, Math.round((image.height / image.width) * width));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;

  let brightness = 0;
  let samples = 0;
  const gray: number[] = [];
  for (let index = 0; index < pixels.length; index += 16) {
    const value = 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2];
    brightness += value;
    gray.push(value);
    samples += 1;
  }
  const average = brightness / samples;

  let variance = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (i >= gray.length) continue;
      const laplacian = Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width] || 0);
      variance += laplacian;
    }
  }

  if (average < 42) return "Зураг хэт бараан байна. Гэрэлтэй газар дахин авбал илүү тод харагдана.";
  if (variance / Math.max(samples, 1) < 4) return "Зураг бүдэг байж магадгүй. Ойроос, тогтвортой авна уу.";
  return null;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const image = await loadImage(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Зураг боловсруулж чадсангүй. Дахин оролдоно уу.");
  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Зураг бэлдэж чадсангүй. Дахин оролдоно уу."));
    }, "image/jpeg", 0.82);
  });

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    warning: qualityWarning(image),
    width,
    height,
  };
}
