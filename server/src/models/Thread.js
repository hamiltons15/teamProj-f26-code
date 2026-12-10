import mongoose from "mongoose"

const threadSchema = new mongoose.Schema
(
    {
        //NOTE: Each Matchup owns exactly one thread
        matchup:
        {
            type : mongoose.Schema.Types.ObjectId,
            ref : "Matchup",
            required : true,
            unique : true
        }
    },
    {
        timestamps : true
    }
)

export const Thread = mongoose.model("Thread", threadSchema)
