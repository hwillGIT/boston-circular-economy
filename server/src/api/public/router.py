"""The routes that anyone may use without a key: finding places, and sending feedback."""

from api.answers import ErrorResponse
from api.dependencies import CurrentPlaceList
from api.refusals import Refusal, explains_refusals
from fastapi import APIRouter, status
from places.actions import list_places

from .schema import FeedbackInput, SearchResponse, SearchResult

# Collects the routes in this file. `main.py` adds them to the server.
router = APIRouter()


@router.get("/ping")
async def ping():
    """Answers "pong". This is the quickest way to see whether the server is awake."""
    return {"message": "pong"}


@router.get(
    "/search",
    response_model=SearchResponse,
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": ErrorResponse,
            "description": "No places have been loaded yet.",
        }
    },
)
@explains_refusals()
def search(places: CurrentPlaceList):
    """Gives every place the site knows. The website does the filtering, so it can react
    right away when a visitor picks something else.
    """
    output = [SearchResult.from_location(location) for location in list_places(places)]

    return SearchResponse(results=output)


@router.post(
    "/feedback",
    status_code=status.HTTP_201_CREATED,
    responses={
        status.HTTP_501_NOT_IMPLEMENTED: {
            "model": ErrorResponse,
            "description": "Feedback submission is not implemented yet.",
        }
    },
)
async def submit_user_feedback(feedback: FeedbackInput):
    """Will take feedback one day. For now it checks the message and answers 501, "not
    there yet".
    """
    # TODO: Store feedback once the backend database is set up, then return 201.
    raise Refusal(
        status.HTTP_501_NOT_IMPLEMENTED,
        "SERVICE_UNAVAILABLE",
        "Feedback submission is not implemented yet.",
    )
