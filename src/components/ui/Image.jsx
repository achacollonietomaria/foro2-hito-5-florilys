import { imageAttributes, imageSource } from '../../utils/image.js'

export default function Image({ src, alt, width, height, loading, decoding, ...props }) {
  return <img src={imageSource(src, import.meta.env.BASE_URL)} alt={alt} {...imageAttributes({ width, height, loading, decoding })} {...props} />
}