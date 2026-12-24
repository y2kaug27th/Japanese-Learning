declare module 'virtual:topics' {
  const topics: import('../topics-plugin').TopicMeta[]
  export default topics
}
declare module 'virtual:topic-text' {
  const text: Record<string, string>
  export default text
}
