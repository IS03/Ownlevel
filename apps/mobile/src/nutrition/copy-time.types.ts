/** The optional time of one copied moment on a past day. Null: «Sin hora», never the original time. */
export type CopyTimeProps = { moment: string; value: string | null; /** Where the picker starts; not a choice. */ initial: string; disabled: boolean; onChange: (time: string | null) => void };
