import { slug } from '../api'

export default function StatusTag({ status }) {
  return <span className={`tag tag-${slug(status)}`}>{status}</span>
}
