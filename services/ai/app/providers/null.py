from app.providers.base import NotAvailable


class NullProvider:
    name = "rules"

    async def triage(self, **_: object) -> dict:
        raise NotAvailable("no AI key")

    async def write(self, **_: object) -> str:
        raise NotAvailable("no AI key")

    async def structured(self, **_: object):
        raise NotAvailable("no AI key")


class NullSpeech:
    name = "off"

    async def transcribe(self, **_: object) -> dict:
        raise NotAvailable("no speech key")
