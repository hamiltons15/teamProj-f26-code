import mongoose from "mongoose"
import { Message } from "../models/Message.js"

export const MESSAGE_USER_FIELDS = {
    path : "user",
    select : "username favoriteTeam",
    populate : { path : "favoriteTeam", select : "externalId name" }
}

const DEFAULT_PAGE_SIZE = 50
const MIN_PAGE_SIZE = 1
const MAX_PAGE_SIZE = 100

export async function getThreadMessages( threadId, { before = null, limit = DEFAULT_PAGE_SIZE } = {})
{
    const pageSize = Math.min(Math.max(limit, MIN_PAGE_SIZE), MAX_PAGE_SIZE)
    const filter = { thread : threadId }

    if(before && mongoose.isObjectIdOrHexString(before)) filter._id = { $lt : before }

    return Message.find(filter)
        .sort({ _id : -1 })
        .limit(pageSize)
        .populate(MESSAGE_USER_FIELDS)
}