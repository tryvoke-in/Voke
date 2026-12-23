export interface IVoiceBrain {
    /** The brain already avoids repeated questions, so the generic loop guard must not replace its replies. */
    readonly managesRepeats?: boolean;
    generateNextQuestion(
        fullMessages: { role: 'user' | 'assistant' | 'system'; content: string }[],
        sysPrompt: string,
        addTokens: (promptTokens: number, completionTokens: number) => void
    ): Promise<{ text: string; apiLabel?: string }>;
}
