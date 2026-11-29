/**
 * Utilidad de optimización y compresión automática de imágenes en el cliente.
 * Reduce fotos pesadas de celulares (5-10 MB) a imágenes web ultra-livianas (40-75 KB)
 * con dimensiones máximas de 800px y calidad gastronómica nítida, ahorrando el 99% de espacio en base de datos.
 */
export const optimizeImageFile = (file: File, maxDimension = 800, quality = 0.82): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      return reject(new Error('El archivo seleccionado no es una imagen válida.'));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Error al leer el archivo.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Error al procesar la imagen.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Redimensionar proporcionalmente respetando la relación de aspecto
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          return resolve(e.target?.result as string);
        }

        // Fondo blanco de respaldo si la imagen original tenía canal alfa transparente
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Suavizado bi-cúbico de alta calidad
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Exportar a JPEG optimizado
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };

      img.src = e.target?.result as string;
    };

    reader.readAsDataURL(file);
  });
};
