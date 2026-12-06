import asyncio

from mistralai import agents

from main import aggregate, describe_columns, filter_rows, get_dataset_summary, load_csv

agent = agents.Agent(
    model="mistral-large-4",
    name="csv-data-analyst-test",
    instructions="Test.",
    tools=[load_csv, describe_columns, filter_rows, aggregate, get_dataset_summary],
    builtins=agents.Builtins(skills=False, subagents=False),
)

CSV = """region,ville,montant
Nord,Lille,120
Sud,Marseille,340
Nord,Dunkerque,80
Sud,Toulouse,210
Nord,Lille,60
"""


async def main() -> None:
    scripted = agents.testing.ScriptedModel(
        [
            agents.testing.call("load_csv", csv_text=CSV, source_name="ventes.csv"),
            agents.testing.call("aggregate", group_by=["region"], aggregations=[{"column": "montant", "function": "sum"}, {"column": "*", "function": "count"}]),
            agents.testing.reply("Agrégats faits."),
            agents.testing.call("filter_rows", column="ville", operator="eq", value="Lille"),
            agents.testing.reply("Filtre fait."),
        ]
    )
    test_agent = agent.override(model=scripted)
    async with agents.local_runtime():
        session = await test_agent.start_session()
        state = await session.run("Charge le CSV et agrège par région.")
        assert isinstance(state, agents.Completed), state
        print(state.text)
        print([call.name for call in state.tool_calls])
        state2 = await session.run("Filtre Lille.")
        assert isinstance(state2, agents.Completed), state2
        print(state2.text)
        print([call.name for call in state2.tool_calls])
        await session.cancel()


if __name__ == "__main__":
    asyncio.run(main())
