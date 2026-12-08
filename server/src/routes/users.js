import { Router } from "express"
import { User } from "../models/User.js"
import { Team } from "../models/Team.js"
import { League } from "../domain/League.js"
import { requireAuth } from "../middleware/auth.js"
import { requireDatabase } from "../middleware/requireDatabase.js"
import { HttpStatus } from "../http/status.js"

export const usersRouter = Router()

// Update the authenticated user's favorite NFL team
usersRouter.put("/team", requireDatabase, requireAuth, async (request, response) => {
    const { favoriteTeam } = request.body || {}
    if(favoriteTeam !== null && (typeof favoriteTeam !== "string" || !favoriteTeam.trim()))
    {
        return response.status(HttpStatus.BAD_REQUEST).json({ error : "A valid favorite team identifier or null is required." })
    }

    try
    {
        // Check that the authenticated user still exists
        if(!(await User.exists({ _id : request.userId })))
        {
            return response.status(HttpStatus.UNAUTHORIZED).json({ error : "Authenticated user no longer exists." })
        }

        // Resolve the ESPN identifier to the stored NFL team
        let team = null
        if(favoriteTeam !== null)
        {
            team = await Team.findOne({ league : League.NFL, externalId : favoriteTeam })
            if(!team)
            {
                return response.status(HttpStatus.NOT_FOUND).json({ error : "NFL team not found." })
            }
        }

        // Only update the user identified by the verified token
        const user = await User.findByIdAndUpdate(request.userId,
            { $set : { favoriteTeam : team ? team._id : null } },
            { returnDocument : "after", runValidators : true })
        if(!user)
        {
            return response.status(HttpStatus.UNAUTHORIZED).json({ error : "Authenticated user no longer exists." })
        }

        return response.status(HttpStatus.OK).json({
            user : { id : user.id, username : user.username, favoriteTeam : team ? team.externalId : null }
        })
    }
    catch(error)
    {
        return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error : "Unable to update favorite team." })
    }
})
